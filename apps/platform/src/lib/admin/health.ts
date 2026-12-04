import { stripeEnv } from "@/lib/payments/stripe-env";
import type { GenerationStatus } from "@/lib/server/generation";
import type { PauseState } from "@/lib/server/generation-pause";
import { paymentProvider } from "@/lib/server/payments";

// The "Saúde" page's rules (E52 PR 6), pure. Each check reads "ok", "atenção" or "Não deu para
// ler" (a source that failed), never a silent ok. `undefined` means the source failed; `null`
// means there is nothing yet. Only variable names ever appear, never their values.

export type HealthState = "ok" | "atencao" | "sem_leitura";

export interface HealthCheck {
  id: string;
  label: string;
  state: HealthState;
  text: string;
}

export interface HealthInput {
  /** The database answered (false: it did not). */
  database: boolean;
  generation: GenerationStatus;
  /** Jobs queued or running past their limits; undefined = could not read. */
  stuckJobs: number | undefined;
  /** Newest service usage snapshot; null = none yet, undefined = could not read. */
  lastCollection: string | null | undefined;
  env: Record<string, string | undefined>;
  /** Whether the team's second factor is on; undefined = could not read. */
  secondFactor: boolean | undefined;
  /** The generation pause; null = could not read. */
  pause: PauseState | null;
}

/** A collection older than this means the daily task did not run. */
export const COLLECTION_STALE_HOURS = 36;

const unreadable = (id: string, label: string): HealthCheck => ({
  id,
  label,
  state: "sem_leitura",
  text: "Não deu para ler agora. Tente atualizar daqui a pouco.",
});

const set = (env: Record<string, string | undefined>, name: string) => Boolean(env[name]?.trim());

export function healthChecks(input: HealthInput, now: Date = new Date()): HealthCheck[] {
  const checks: HealthCheck[] = [];

  checks.push(
    input.database
      ? { id: "database", label: "Banco de dados", state: "ok", text: "Respondendo." }
      : {
          id: "database",
          label: "Banco de dados",
          state: "atencao",
          text: "Não respondeu. Os outros itens podem estar sem leitura por isso.",
        },
  );

  const generation = input.generation;
  checks.push(
    generation.ready
      ? {
          id: "generation",
          label: "Geração de sites",
          state: "ok",
          text: generation.enforced
            ? "Configurada: a fila, a hospedagem e os endereços estão definidos."
            : "Ambiente de desenvolvimento: as tarefas esperam o executor local.",
        }
      : {
          id: "generation",
          label: "Geração de sites",
          state: "atencao",
          text: `Fechada para clientes. Faltam as variáveis: ${generation.missing.join(", ")}.`,
        },
  );

  if (input.pause === null) checks.push(unreadable("pause", "Pausa da geração"));
  else if (input.pause.paused) {
    const reason = input.pause.reason ? ` Motivo: ${input.pause.reason}` : "";
    checks.push({
      id: "pause",
      label: "Pausa da geração",
      state: "atencao",
      text: `Pausada: novas direções e montagens esperam. A publicação continua.${reason}`,
    });
  } else {
    checks.push({
      id: "pause",
      label: "Pausa da geração",
      state: "ok",
      text: "Funcionando normalmente.",
    });
  }

  if (input.stuckJobs === undefined) checks.push(unreadable("jobs", "Fila de tarefas"));
  else if (input.stuckJobs > 0) {
    const count = input.stuckJobs === 1 ? "1 tarefa parada" : `${input.stuckJobs} tarefas paradas`;
    checks.push({
      id: "jobs",
      label: "Fila de tarefas",
      state: "atencao",
      text: `${count} além do tempo normal. Veja em Hoje.`,
    });
  } else {
    checks.push({
      id: "jobs",
      label: "Fila de tarefas",
      state: "ok",
      text: "Nenhuma tarefa parada.",
    });
  }

  if (input.lastCollection === undefined) {
    checks.push(unreadable("collection", "Coleta dos serviços"));
  } else if (input.lastCollection === null) {
    checks.push({
      id: "collection",
      label: "Coleta dos serviços",
      state: "atencao",
      text: "Nenhuma coleta ainda. Use “Atualizar agora” em Serviços.",
    });
  } else {
    const hours = (now.getTime() - new Date(input.lastCollection).getTime()) / 3_600_000;
    checks.push(
      hours > COLLECTION_STALE_HOURS
        ? {
            id: "collection",
            label: "Coleta dos serviços",
            state: "atencao",
            text: `A última coleta tem ${Math.floor(hours)} horas: a tarefa diária não rodou.`,
          }
        : {
            id: "collection",
            label: "Coleta dos serviços",
            state: "ok",
            text: "Coletados nas últimas 36 horas.",
          },
    );
  }

  const alertNames = ["ALERT_EMAIL_TO", "ALERT_EMAIL_FROM", "RESEND_API_KEY"];
  const missingAlert = alertNames.filter((name) => !set(input.env, name));
  checks.push(
    missingAlert.length === 0
      ? {
          id: "alerts",
          label: "E-mails de alerta da equipe",
          state: "ok",
          text: "Configurados.",
        }
      : {
          id: "alerts",
          label: "E-mails de alerta da equipe",
          state: "atencao",
          text: `Sem e-mail de alerta. Faltam: ${missingAlert.join(", ")}.`,
        },
  );

  checks.push(paymentsCheck(input.env));

  if (input.secondFactor === undefined) {
    checks.push(unreadable("second_factor", "Verificação em duas etapas"));
  } else {
    checks.push(
      input.secondFactor
        ? {
            id: "second_factor",
            label: "Verificação em duas etapas",
            state: "ok",
            text: "Ligada para a equipe.",
          }
        : {
            id: "second_factor",
            label: "Verificação em duas etapas",
            state: "atencao",
            text: "Desligada para a equipe (decisão temporária do dono).",
          },
    );
  }

  return checks;
}

/** Payments as the server will actually run them (E53), not as PAYMENTS_MODE reads. */
function paymentsCheck(env: Record<string, string | undefined>): HealthCheck {
  const base = { id: "payments", label: "Pagamentos" };
  const provider = paymentProvider(env);
  if (provider?.id === "stub") {
    return { ...base, state: "atencao", text: "Pagamentos de teste: nada é cobrado de verdade." };
  }
  if (provider?.id !== "stripe") {
    return { ...base, state: "atencao", text: "Desligados: não dá para publicar." };
  }
  const stripe = stripeEnv(env);
  if (!stripe.ok) {
    return {
      ...base,
      state: "atencao",
      text: `Stripe sem chaves válidas: o pagamento não abre. Confira: ${stripe.invalid.join(", ")}.`,
    };
  }
  return stripe.livemode
    ? { ...base, state: "ok", text: "Stripe ligado: cobranças reais." }
    : { ...base, state: "atencao", text: "Stripe em modo de teste: nada é cobrado de verdade." };
}

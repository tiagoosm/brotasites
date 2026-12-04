"use client";

import { AlertTriangle, CheckCircle2, CircleHelp, Download } from "lucide-react";
import { useCallback, useEffect, useId, useState } from "react";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { AdminPage, Card, EmptyState, ErrorState } from "@/components/admin/ui";
import { Loading } from "@/components/shared/page-state";
import { adminGet, adminPost } from "@/lib/admin/client";
import type { HealthCheck } from "@/lib/admin/health";
import type { SystemAnswer } from "@/lib/server/health";

// E52 PR 6, "Sistema > Saúde": whether each part works, the generation pause (with a reason and
// a confirmation), the latest team actions and the spreadsheets. Every state is said in words,
// not only by colour.

const when = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "short",
  timeStyle: "short",
});

const STATE = {
  ok: { word: "Ok", Icon: CheckCircle2, className: "text-leaf-deep" },
  atencao: { word: "Atenção", Icon: AlertTriangle, className: "text-[#8a5a00]" },
  sem_leitura: { word: "Não deu para ler", Icon: CircleHelp, className: "text-ink-soft" },
} as const;

function Check({ check }: { check: HealthCheck }) {
  const { word, Icon, className } = STATE[check.state];
  return (
    <li className="grid gap-1 border-t border-line py-3 first:border-t-0 sm:grid-cols-[14rem_1fr] sm:gap-4">
      <p className="font-semibold">{check.label}</p>
      <p className="text-[0.9375rem]">
        <span className={`mr-2 inline-flex items-center gap-1 font-semibold ${className}`}>
          <Icon aria-hidden="true" className="size-4" />
          {word}.
        </span>
        <span className="text-ink-soft">{check.text}</span>
      </p>
    </li>
  );
}

function Pause({ data, onDone }: { data: SystemAnswer; onDone: () => Promise<void> }) {
  const [reason, setReason] = useState("");
  const id = useId();
  const pause = data.pause;
  if (!pause) {
    return (
      <p className="text-[0.9375rem] text-ink-soft">
        Não deu para ler a pausa agora. Tente atualizar daqui a pouco.
      </p>
    );
  }
  if (pause.paused) {
    return (
      <div className="grid gap-3">
        <p className="text-[0.9375rem]">
          <strong>Pausada</strong>
          {pause.since ? ` desde ${when.format(new Date(pause.since))}` : ""}
          {pause.byYou ? ", por você" : ""}.{pause.reason ? ` Motivo: ${pause.reason}` : ""}
        </p>
        <p className="text-[0.9375rem] text-ink-soft">
          Ao retomar, as tarefas que esperavam começam na hora.
        </p>
        <div>
          <ConfirmAction
            label="Retomar a geração"
            run={() => adminPost("/api/admin/system", { action: "resume", confirm: true })}
            onDone={onDone}
          />
        </div>
      </div>
    );
  }
  return (
    <div className="grid gap-3">
      <p className="text-[0.9375rem] text-ink-soft">
        Use se o gasto de IA disparar ou algo der errado na geração. Novas direções e montagens
        esperam na fila; a publicação de sites pagos continua. Os clientes veem um aviso e não
        perdem rodadas.
      </p>
      <label htmlFor={id} className="grid max-w-xl gap-1 text-[0.9375rem] font-semibold">
        Motivo da pausa
        <input
          id={id}
          value={reason}
          maxLength={300}
          onChange={(event) => setReason(event.target.value)}
          className="min-h-11 rounded-md border border-line-strong bg-background px-3 font-normal"
          placeholder="Ex.: gasto de IA acima do normal"
        />
      </label>
      <div>
        <ConfirmAction
          label="Pausar a geração"
          run={async () => {
            if (reason.trim().length < 3) {
              throw new Error("Escreva o motivo (pelo menos 3 letras).");
            }
            await adminPost("/api/admin/system", {
              action: "pause",
              reason: reason.trim(),
              confirm: true,
            });
            setReason("");
          }}
          onDone={onDone}
        />
      </div>
    </div>
  );
}

const DOWNLOAD =
  "inline-flex min-h-11 items-center gap-2 rounded-md border border-line-strong px-4 text-[0.9375rem] font-semibold hover:bg-muted";

export default function SystemPage() {
  const [data, setData] = useState<SystemAnswer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await adminGet<SystemAnswer>("/api/admin/system"));
    } catch (caught) {
      setError((caught as Error).message);
    }
  }, []);

  useEffect(() => {
    document.title = "Sistema · BrotaSites";
    void load();
  }, [load]);

  return (
    <AdminPage
      title="Saúde do sistema"
      description="Se cada parte está funcionando, a pausa da geração e o que a equipe fez por último."
    >
      {error ? (
        <ErrorState title="Não foi possível abrir o sistema." text={error} onRetry={load} />
      ) : !data ? (
        <Loading />
      ) : (
        <>
          <Card as="section" labelledBy="saude" className="min-w-0">
            <h2 id="saude" className="mb-2 font-display text-[1.375rem]">
              Como está
            </h2>
            <ul>
              {data.checks.map((check) => (
                <Check key={check.id} check={check} />
              ))}
            </ul>
          </Card>
          <Card as="section" labelledBy="pausa" className="min-w-0">
            <h2 id="pausa" className="mb-2 font-display text-[1.375rem]">
              Pausa da geração
            </h2>
            <Pause data={data} onDone={load} />
          </Card>
          <Card as="section" labelledBy="registro" className="min-w-0">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <h2 id="registro" className="font-display text-[1.375rem]">
                Registro da equipe
              </h2>
              <div className="flex flex-wrap gap-3">
                <a href="/api/admin/system/export?tipo=registro" download className={DOWNLOAD}>
                  <Download aria-hidden="true" className="size-4" />
                  Baixar registro (CSV)
                </a>
                <a href="/api/admin/system/export?tipo=sites" download className={DOWNLOAD}>
                  <Download aria-hidden="true" className="size-4" />
                  Baixar lista de sites (CSV)
                </a>
              </div>
            </div>
            {data.audit === null ? (
              <p className="text-[0.9375rem] text-ink-soft">
                Não deu para ler o registro agora. Tente atualizar daqui a pouco.
              </p>
            ) : data.audit.length === 0 ? (
              <EmptyState
                title="Nenhuma ação registrada ainda."
                text="Cada aprovação, nova tentativa, pausa ou mudança de limite aparece aqui."
              />
            ) : (
              <section
                className="overflow-x-auto"
                // biome-ignore lint/a11y/noNoninteractiveTabindex: the table scrolls sideways on a phone; the keyboard needs to reach it
                tabIndex={0}
                aria-label="Tabela do registro; role para os lados para ver tudo"
              >
                <table className="w-full text-left text-[0.9375rem]">
                  <caption className="sr-only">As 50 ações mais recentes da equipe</caption>
                  <thead>
                    <tr className="text-ink-soft">
                      <th scope="col" className="py-2 pr-4 font-medium">
                        Quando
                      </th>
                      <th scope="col" className="py-2 pr-4 font-medium">
                        Quem
                      </th>
                      <th scope="col" className="py-2 pr-4 font-medium">
                        Ação
                      </th>
                      <th scope="col" className="py-2 font-medium">
                        Detalhes
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.audit.map((row) => (
                      <tr key={row.id} className="border-t border-line align-top">
                        <td className="py-2 pr-4 whitespace-nowrap tabular-nums">
                          {when.format(new Date(row.at))}
                        </td>
                        <td className="py-2 pr-4 whitespace-nowrap">{row.who}</td>
                        <td className="py-2 pr-4">{row.label}</td>
                        <td className="py-2 text-ink-soft">
                          {Object.values(row.detail).map(String).join(", ") || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}
          </Card>
        </>
      )}
    </AdminPage>
  );
}

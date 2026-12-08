import { formatBRL } from "@/config/pricing";
import { brazilDate } from "@/lib/ownership";
import type { RenewalWindow, RenewalWithdrawal } from "@/lib/renewal";

// The words of the renewal block on the site's page (E54 PR 2), from what the server answered
// (GET /api/sites/[id]/renewal). One title, one or two sentences, and the button when there is
// something to pay. The page never computes money: the price comes from the server.

export type RenewalStatus = RenewalWindow & {
  coveredUntil: string | null;
  priceCents: number;
  planName: string;
  /** Withdrawing from the last renewal paid (E55); null when there is nothing to offer. */
  withdrawal?: RenewalWithdrawal | null;
};

export interface RenewalViewModel {
  tone: "calm" | "urgent" | "closed";
  title: string;
  text: string;
  action?: string;
}

const day = (iso: string | null) => (iso ? brazilDate(new Date(iso)) : "");

export function renewalView(status: RenewalStatus, siteStatus: string): RenewalViewModel | null {
  const price = formatBRL(status.priceCents / 100);
  const end = day(status.coveredUntil);
  switch (status.state) {
    case "too_early":
      return {
        tone: "calm",
        title: `Hospedagem paga até ${end}`,
        text: `A renovação abre em ${day(status.opensAt)}. Custa ${price} por mais 12 meses no plano ${status.planName}, em um pagamento só.`,
      };
    case "open":
      if (siteStatus === "grace") {
        return {
          tone: "urgent",
          title: `A hospedagem terminou em ${end}`,
          text: `O site continua no ar até ${day(status.graceEndsAt)}. Se não for renovado até lá, ele sai do ar. Renove e ele fica no ar até ${day(status.coversUntil)}.`,
          action: `Renovar por ${price}`,
        };
      }
      return {
        tone: "calm",
        title: `A hospedagem termina em ${end}`,
        text: `Renove e o site fica no ar até ${day(status.coversUntil)}. Os dias que faltam não se perdem. Pagamento único, com Pix ou cartão.`,
        action: `Renovar por ${price}`,
      };
    case "too_late":
      return {
        tone: "closed",
        title: "O prazo para renovar terminou",
        // The daily routine takes it offline: until it runs, the site is still in grace.
        text:
          siteStatus === "grace"
            ? `A hospedagem terminou em ${end} e não foi renovada a tempo. O site sai do ar nas próximas horas.`
            : `A hospedagem terminou em ${end} e não foi renovada a tempo, então o site saiu do ar.`,
      };
    default:
      return null;
  }
}

/** The line shown on the way back from Stripe's page (?volta=ok|cancelado). */
export function renewalReturn(
  volta: string | null,
  paymentStatus: string | null,
  /** The page stopped reading the payment while it was still pending. */
  gaveUp = false,
): string | null {
  if (volta === "cancelado") return "O pagamento não foi concluído. Nada foi cobrado.";
  if (volta !== "ok") return null;
  if (paymentStatus === "paid") return "Renovação confirmada. Obrigado.";
  if (paymentStatus === "pending" && gaveUp) {
    return "A confirmação está demorando mais que o normal. Atualize a página daqui a pouco para ver o resultado.";
  }
  if (paymentStatus === "pending" || paymentStatus === null) {
    return "Recebemos o seu pagamento e estamos confirmando. Com Pix pode levar alguns minutos.";
  }
  return "O pagamento não foi aprovado. Nada foi cobrado. Tente de novo.";
}

const time = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));

export interface RenewalWithdrawalViewModel {
  text: string;
  /** The button that opens the confirmation. */
  action?: string;
  /** What withdrawing does, said before the client confirms. */
  confirm?: string;
  confirmAction?: string;
}

/**
 * Withdrawing from the last renewal (E55): within the guarantee days of paying it, on the same
 * page where it was bought (Decreto 7.962/2013 art. 5 § 1). The site stays online: once the
 * team refunds it, the hosting ends where it ended before this renewal.
 */
/** Where the site stands once the renewal is refunded: never "online" when it would not be. */
function afterRefundText(withdrawal: Extract<RenewalWithdrawal, { state: "available" }>): string {
  const { previousEnd, graceEndsAt, afterRefund } = withdrawal;
  if (!previousEnd) {
    return "O site continua no ar, e a hospedagem volta a terminar na data paga antes desta renovação.";
  }
  const before = `A hospedagem paga antes desta renovação terminou em ${day(previousEnd)}`;
  if (afterRefund === "grace" && graceEndsAt) {
    return `${before}: com a devolução, o site fica em carência até ${day(graceEndsAt)} e depois sai do ar.`;
  }
  if (afterRefund === "offline") {
    return `${before}${graceEndsAt ? ` e a carência acabou em ${day(graceEndsAt)}` : ""}: com a devolução, o site sai do ar.`;
  }
  return `O site continua no ar até ${day(previousEnd)}, quando terminava a hospedagem paga antes desta renovação.`;
}

export function renewalWithdrawalView(
  withdrawal: RenewalWithdrawal | null | undefined,
): RenewalWithdrawalViewModel | null {
  if (!withdrawal) return null;
  const amount = formatBRL(withdrawal.amountCents / 100);
  if (withdrawal.state === "requested") {
    return {
      text: `Desistência da renovação recebida em ${day(withdrawal.requestedAt)}. Vamos devolver ${amount} pelo mesmo meio de pagamento.`,
    };
  }
  return {
    text: `Mudou de ideia? Até ${day(withdrawal.until)} às ${time(withdrawal.until)} você pode desistir desta renovação e receber ${amount} de volta.`,
    action: "Desistir da renovação",
    confirm: `Desistir da renovação e receber de volta ${amount}? ${afterRefundText(withdrawal)} Se o domínio do plano já tiver sido renovado, ele continua renovado.`,
    confirmAction: `Sim, desistir e receber ${amount}`,
  };
}

import { formatBRL } from "@/config/pricing";
import { brazilDate } from "@/lib/ownership";
import type { RenewalWindow } from "@/lib/renewal";

// The words of the renewal block on the site's page (E54 PR 2), from what the server answered
// (GET /api/sites/[id]/renewal). One title, one or two sentences, and the button when there is
// something to pay. The page never computes money: the price comes from the server.

export type RenewalStatus = RenewalWindow & {
  coveredUntil: string | null;
  priceCents: number;
  planName: string;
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

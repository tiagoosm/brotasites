import { describe, expect, it } from "vitest";
import { formatBRL } from "@/config/pricing";
import { renewalReturn, renewalView, renewalWithdrawalView } from "./renewal-view";

const R149 = formatBRL(149);

const base = { coveredUntil: "2027-01-10T12:00:00.000Z", priceCents: 14900, planName: "Completo" };
const open = {
  ...base,
  state: "open" as const,
  coversFrom: "2027-01-10T12:00:00.000Z",
  coversUntil: "2028-01-10T12:00:00.000Z",
  graceEndsAt: "2027-02-09T12:00:00.000Z",
};

describe("renewalView", () => {
  it("before the window: the end of hosting, when renewing opens and the price", () => {
    const view = renewalView(
      { ...base, state: "too_early", opensAt: "2026-11-11T12:00:00.000Z" },
      "live",
    );
    expect(view).toEqual({
      tone: "calm",
      title: "Hospedagem paga até 10/01/2027",
      text: `A renovação abre em 11/11/2026. Custa ${R149} por mais 12 meses no plano Completo, em um pagamento só.`,
    });
  });

  it("in the window: the end, what the renewal buys, and the button with the price", () => {
    expect(renewalView(open, "live")).toEqual({
      tone: "calm",
      title: "A hospedagem termina em 10/01/2027",
      text: "Renove e o site fica no ar até 10/01/2028. Os dias que faltam não se perdem. Pagamento único, com Pix ou cartão.",
      action: `Renovar por ${R149}`,
    });
  });

  it("in grace: urgent, says until when it stays online and what happens next", () => {
    expect(renewalView(open, "grace")).toEqual({
      tone: "urgent",
      title: "A hospedagem terminou em 10/01/2027",
      text: "O site continua no ar até 09/02/2027. Se não for renovado até lá, ele sai do ar. Renove e ele fica no ar até 10/01/2028.",
      action: `Renovar por ${R149}`,
    });
  });

  it("after the grace days: closed, nothing to buy", () => {
    expect(renewalView({ ...base, state: "too_late" }, "offline")).toEqual({
      tone: "closed",
      title: "O prazo para renovar terminou",
      text: "A hospedagem terminou em 10/01/2027 e não foi renovada a tempo, então o site saiu do ar.",
    });
  });

  it("after the grace days, before the routine runs: the time is over, it goes offline soon", () => {
    expect(renewalView({ ...base, state: "too_late" }, "grace")).toEqual({
      tone: "closed",
      title: "O prazo para renovar terminou",
      text: "A hospedagem terminou em 10/01/2027 e não foi renovada a tempo. O site sai do ar nas próximas horas.",
    });
  });

  it("shows nothing for a site not paid or being withdrawn", () => {
    expect(renewalView({ ...base, state: "not_paid" }, "live")).toBeNull();
    expect(renewalView({ ...base, state: "withdrawn" }, "offline")).toBeNull();
  });
});

describe("renewalReturn", () => {
  it("says what happened on the way back from the payment page", () => {
    expect(renewalReturn("cancelado", null)).toBe(
      "O pagamento não foi concluído. Nada foi cobrado.",
    );
    expect(renewalReturn("ok", "paid")).toBe("Renovação confirmada. Obrigado.");
    expect(renewalReturn("ok", "pending")).toBe(
      "Recebemos o seu pagamento e estamos confirmando. Com Pix pode levar alguns minutos.",
    );
    expect(renewalReturn("ok", "failed")).toBe(
      "O pagamento não foi aprovado. Nada foi cobrado. Tente de novo.",
    );
    expect(renewalReturn(null, null)).toBeNull();
    // Still pending after the page stopped reading: say how to see the outcome.
    expect(renewalReturn("ok", "pending", true)).toBe(
      "A confirmação está demorando mais que o normal. Atualize a página daqui a pouco para ver o resultado.",
    );
  });
});

describe("renewalWithdrawalView (E55)", () => {
  it("offers the withdrawal with its last day and the amount, and says what changes", () => {
    const view = renewalWithdrawalView({
      state: "available",
      until: "2026-12-25T12:00:00.000Z",
      amountCents: 14900,
      previousEnd: "2027-01-10T12:00:00.000Z",
      graceEndsAt: "2027-02-09T12:00:00.000Z",
      afterRefund: "online",
    });
    expect(view?.text).toBe(
      `Mudou de ideia? Até 25/12/2026 às 09:00 você pode desistir desta renovação e receber ${R149} de volta.`,
    );
    expect(view?.action).toBe("Desistir da renovação");
    expect(view?.confirm).toContain(`Desistir da renovação e receber de volta ${R149}?`);
    expect(view?.confirm).toContain("O site continua no ar até 10/01/2027");
    expect(view?.confirm).toContain("ele continua renovado");
    expect(view?.confirmAction).toBe(`Sim, desistir e receber ${R149}`);
  });

  it("confirms a request received, with no button", () => {
    const view = renewalWithdrawalView({
      state: "requested",
      requestedAt: "2026-12-19T10:00:00.000Z",
      amountCents: 14900,
    });
    expect(view).toEqual({
      text: `Desistência da renovação recebida em 19/12/2026. Vamos devolver ${R149} pelo mesmo meio de pagamento.`,
    });
  });

  it("never says the site stays online when the renewal was paid after the end (E55)", () => {
    const paidAfterEnd = (afterRefund: "grace" | "offline") =>
      renewalWithdrawalView({
        state: "available",
        until: "2026-12-25T12:00:00.000Z",
        amountCents: 14900,
        previousEnd: "2026-12-10T12:00:00.000Z",
        graceEndsAt: "2027-01-09T12:00:00.000Z",
        afterRefund,
      });
    expect(paidAfterEnd("grace")?.confirm).toContain(
      "A hospedagem paga antes desta renovação terminou em 10/12/2026: com a devolução, o site fica em carência até 09/01/2027 e depois sai do ar.",
    );
    expect(paidAfterEnd("offline")?.confirm).toContain(
      "A hospedagem paga antes desta renovação terminou em 10/12/2026 e a carência acabou em 09/01/2027: com a devolução, o site sai do ar.",
    );
    for (const kind of ["grace", "offline"] as const) {
      expect(paidAfterEnd(kind)?.confirm).not.toContain("continua no ar");
    }
  });

  it("shows nothing without a withdrawal to offer", () => {
    expect(renewalWithdrawalView(null)).toBeNull();
    expect(renewalWithdrawalView(undefined)).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { pendingRefundText, type RefundRow, refundKindLabel } from "./refund-requests";

const row = (kind: RefundRow["kind"], status: RefundRow["status"] = "requested"): RefundRow => ({
  id: kind ?? "x",
  kind,
  amount_cents: 14900,
  status,
  requested_at: "2026-12-08T12:00:00Z",
  resolved_at: null,
  note: null,
});

describe("the team's refund list (E55)", () => {
  it("names a renewal's withdrawal apart from the purchase's", () => {
    expect(refundKindLabel("renewal")).toBe("desistência da renovação");
    expect(refundKindLabel("withdrawal")).toBe("desistência");
    expect(refundKindLabel("team")).toBe("reembolso feito no painel da Stripe");
  });

  it("says what the client withdrew from while a refund waits", () => {
    expect(pendingRefundText([row("renewal")])).toMatch(/desistiu da renovação dentro dos 7 dias/);
    expect(pendingRefundText([row("withdrawal")])).toMatch(/desistiu da compra dentro/);
    expect(pendingRefundText([row("withdrawal"), row("renewal")])).toMatch(
      /da compra e da renovação/,
    );
    expect(pendingRefundText([row("renewal", "refunded")])).toBeNull();
  });
});

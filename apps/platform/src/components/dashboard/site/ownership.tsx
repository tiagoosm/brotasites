"use client";

import { Button } from "@/components/ui/button";
import { planOf, pricing } from "@/config/pricing";
import { brazilDate, ownership } from "@/lib/ownership";
import type { WithdrawalInfo } from "@/lib/sites";

/**
 * E50: "O site é seu" only after the guarantee days from the payment. During them, the copy's
 * button is shown off, with the day it opens; the Essencial plan has no copy (said in one
 * sentence, no promise of another plan).
 */
export function Ownership({
  withdrawal,
  free = false,
  disabled,
  onDownload,
}: {
  withdrawal: WithdrawalInfo;
  /** E67: the team's own site, or a courtesy: the copy is open. */
  free?: boolean;
  disabled: boolean;
  onDownload: () => void;
}) {
  const state = ownership(withdrawal.plan, withdrawal.paidAt, undefined, free);
  if (state.kind === "not-paid") return null;
  const day = brazilDate(state.ownedFrom);
  if (state.kind === "no-copy") {
    return (
      <div id="baixar" className="grid scroll-mt-6 gap-1.5">
        <p className="font-semibold">
          {state.owned ? "O site é seu." : `O site passa a ser seu em ${day}.`}
        </p>
        <p className="text-sm text-ink-soft">
          O plano {planOf(withdrawal.plan ?? pricing.defaultPlan).name} não inclui a cópia do site
          para baixar.
        </p>
      </div>
    );
  }
  const waiting = state.kind === "waiting";
  return (
    <div id="baixar" className="grid scroll-mt-6 gap-2">
      <p className="font-semibold">
        {waiting ? `O site passa a ser seu em ${day}.` : "O site é seu."}
      </p>
      <Button
        variant="outline"
        size="lg"
        className="justify-self-start"
        disabled={disabled || waiting}
        aria-describedby="baixar-nota"
        onClick={onDownload}
      >
        Baixar o site (.zip)
      </Button>
      <p id="baixar-nota" className="text-sm text-ink-soft">
        {waiting
          ? `A cópia fica disponível a partir de ${day}, depois dos ${pricing.guaranteeDays} dias de garantia. Até lá, você ainda pode desistir da compra.`
          : "Guarde ou hospede onde quiser."}
      </p>
    </div>
  );
}

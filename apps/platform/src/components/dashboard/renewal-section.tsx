"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  type RenewalStatus,
  renewalReturn,
  renewalView,
  renewalWithdrawalView,
} from "@/lib/renewal-view";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

// The site page's "Hospedagem" block (E54): until when the site is paid, when the yearly renewal
// opens, the button to pay it on Stripe's page, the grace period and its end. The words come from
// lib/renewal-view.ts; the window and the price from the server.

const POLL_MS = 4000;
/** About 10 minutes: a Pix can take a few. */
const POLL_LIMIT = 150;

export function RenewalSection({
  siteId,
  siteStatus,
  onRenewed,
  onCanRenew,
  withdrawalOnly = false,
}: {
  siteId: string;
  siteStatus: string;
  /** Offline by the owner or the team, or suspended: no renewing, but the withdrawal stays (E55). */
  withdrawalOnly?: boolean;
  /** Called once a renewal is confirmed, so the page reloads the site's status. */
  onRenewed: () => void;
  /** Whether there is a renewal to pay now: the page's main action then. */
  onCanRenew?: (open: boolean) => void;
}) {
  const params = useSearchParams();
  const volta = params.get("volta");
  const paymentId = params.get("p");
  const [status, setStatus] = useState<RenewalStatus | null>(null);
  const [payment, setPayment] = useState<string | null>(null);
  const [gaveUp, setGaveUp] = useState(false);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const response = await fetch(`/api/sites/${siteId}/renewal`, { cache: "no-store" });
    if (response.ok) setStatus((await response.json()) as RenewalStatus);
  }, [siteId]);

  useEffect(() => {
    void load().catch(() => {});
  }, [load]);

  // Back from Stripe: read the renewal's own row until the webhook confirms it (a Pix can take
  // a few minutes), then refresh the block and the page once.
  useEffect(() => {
    if (volta !== "ok" || !paymentId || !/^[0-9a-f-]{36}$/i.test(paymentId)) return;
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    let reads = 0;
    let stopped = false;
    const read = async () => {
      const { data } = await supabase
        .from("payments")
        .select("status")
        .eq("id", paymentId)
        .eq("site_id", siteId)
        .eq("purpose", "renewal")
        .maybeSingle();
      if (stopped) return;
      const current = (data as { status: string } | null)?.status ?? null;
      setPayment(current);
      if (current === "paid") {
        stopped = true;
        await load().catch(() => {});
        onRenewed();
      } else if (current !== "pending") {
        stopped = true;
      } else if (++reads >= POLL_LIMIT) {
        stopped = true;
        setGaveUp(true);
      }
    };
    void read();
    const timer = setInterval(() => {
      if (stopped) clearInterval(timer);
      else void read();
    }, POLL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [volta, paymentId, siteId, load, onRenewed]);

  async function renew() {
    setOpening(true);
    setError(null);
    try {
      const response = await fetch(`/api/sites/${siteId}/renewal/checkout`, { method: "POST" });
      const body = (await response.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!response.ok || !body.url) {
        throw new Error(body.error ?? "Não foi possível abrir o pagamento agora. Tente de novo.");
      }
      window.location.assign(body.url);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Tente de novo.");
      setOpening(false);
    }
  }

  // E55: withdrawing from the last renewal, on the page where it was bought.
  async function withdraw() {
    setWithdrawing(true);
    setWithdrawError(null);
    try {
      const response = await fetch(`/api/sites/${siteId}/renewal/withdraw`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirm: true }),
      });
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        throw new Error(
          body.error ?? "Não foi possível enviar a desistência agora. Tente de novo.",
        );
      }
      setConfirming(false);
      await load();
    } catch (caught) {
      setWithdrawError(caught instanceof Error ? caught.message : "Tente de novo.");
      setConfirming(false);
      // The window may have closed, or the renewal been refunded: show what holds now.
      await load().catch(() => undefined);
    }
    setWithdrawing(false);
  }

  const view = !withdrawalOnly && status ? renewalView(status, siteStatus) : null;
  const payable = Boolean(view?.action) && payment !== "paid" && payment !== "pending";
  useEffect(() => onCanRenew?.(payable), [payable, onCanRenew]);
  const back = withdrawalOnly ? null : renewalReturn(volta, payment, gaveUp);
  const giveBack = renewalWithdrawalView(status?.withdrawal);
  if (!view && !back && !giveBack) return null;
  return (
    <section
      id="renovacao"
      aria-labelledby="renovacao-titulo"
      className={cn(
        "grid scroll-mt-6 gap-3 rounded-xl border p-5",
        view?.tone === "urgent"
          ? "border-pollen/60 bg-pollen/10"
          : view?.tone === "closed"
            ? "border-input bg-muted/40"
            : "border-input bg-card",
      )}
    >
      <p className="text-sm font-semibold uppercase tracking-wide text-ink-soft">Hospedagem</p>
      {view ? (
        <>
          <h2 id="renovacao-titulo" className="text-[1.0625rem] font-semibold">
            {view.title}
          </h2>
          <p className="text-[0.9375rem] text-ink-soft">{view.text}</p>
        </>
      ) : (
        <h2 id="renovacao-titulo" className="text-[1.0625rem] font-semibold">
          Renovação
        </h2>
      )}
      <p role="status" className="empty:hidden text-[0.9375rem] font-semibold text-leaf-deep">
        {back}
      </p>
      {error && (
        <p role="alert" className="text-[0.9375rem] font-semibold text-destructive">
          {error}
        </p>
      )}
      {view?.action && payment !== "paid" && !(volta === "ok" && payment === "pending") && (
        <Button
          type="button"
          size="lg"
          variant={view.tone === "urgent" ? "default" : "outline"}
          className="justify-self-start"
          aria-busy={opening || undefined}
          disabled={opening}
          onClick={() => void renew()}
        >
          {opening ? "Abrindo o pagamento…" : view.action}
        </Button>
      )}
      {giveBack && (
        <div className="grid gap-3 border-t border-line pt-3">
          <p role={giveBack.action ? undefined : "status"} className="text-[0.9375rem]">
            {confirming && giveBack.confirm ? giveBack.confirm : giveBack.text}
          </p>
          {withdrawError && (
            <p role="alert" className="text-[0.9375rem] font-semibold text-destructive">
              {withdrawError}
            </p>
          )}
          {giveBack.action && !confirming && (
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="justify-self-start"
              onClick={() => setConfirming(true)}
            >
              {giveBack.action}
            </Button>
          )}
          {giveBack.confirmAction && confirming && (
            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                variant="destructive"
                size="lg"
                className="h-auto min-h-12 py-3 text-center whitespace-normal"
                aria-busy={withdrawing || undefined}
                disabled={withdrawing}
                onClick={() => void withdraw()}
              >
                {withdrawing ? "Enviando…" : giveBack.confirmAction}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="lg"
                disabled={withdrawing}
                onClick={() => {
                  setConfirming(false);
                  setWithdrawError(null);
                }}
              >
                Voltar
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

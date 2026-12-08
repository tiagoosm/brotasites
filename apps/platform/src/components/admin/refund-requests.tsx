"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatBRL, pricing } from "@/config/pricing";
import { adminPost } from "@/lib/admin/client";

/** Stripe refunds a Pix within this many days of the payment (lib/server/stripe-refund.ts). */
const PIX_REFUND_DAYS = 90;

// "Desistência" (E43), on a site's page in the team panel. The client withdrew within 7 days of
// paying (direito de arrependimento); the team refunds at once (Decreto 7.962/2013 art. 5, §3:
// tell the bank or card company so the charge is not billed or is refunded). E53 PR 4: a Stripe
// payment is refunded from here ("Reembolsar na Stripe", after a confirmation that names the
// amount); any other payment, or a Pix past Stripe's 90 days, is returned another way and
// recorded with "Marcar como devolvido". Either marks the charge refunded and tells the client.
// A refund made in Stripe's dashboard shows here too (kind "team").

export interface RefundRow {
  id: string;
  /**
   * "withdrawal": the client withdrew from the purchase; "renewal": from a renewal (E55);
   * "team": refunded in Stripe's dashboard.
   */
  kind?: "withdrawal" | "team" | "renewal";
  amount_cents: number;
  status: "requested" | "refunded";
  requested_at: string;
  resolved_at: string | null;
  note: string | null;
  provider?: string | null;
  method?: string | null;
  paid_at?: string | null;
}

/** What the row is, in the team's words. */
export function refundKindLabel(kind: RefundRow["kind"]): string {
  if (kind === "team") return "reembolso feito no painel da Stripe";
  if (kind === "renewal") return "desistência da renovação";
  return "desistência";
}

/** The line above the list while a refund waits: what the client withdrew from. */
export function pendingRefundText(refunds: RefundRow[]): string | null {
  const waiting = refunds.filter((row) => row.status === "requested");
  if (waiting.length === 0) return null;
  const what = waiting.every((row) => row.kind === "renewal")
    ? "da renovação"
    : waiting.some((row) => row.kind === "renewal")
      ? "da compra e da renovação"
      : "da compra";
  return `O cliente desistiu ${what} dentro dos ${pricing.guaranteeDays} dias (direito de arrependimento). Devolva o valor integral`;
}

/** "stripe" when the refund button applies, "pix_too_old" past Stripe's window, else "manual". */
export function refundRoute(row: RefundRow, now = Date.now()): "stripe" | "pix_too_old" | "manual" {
  if (row.provider !== "stripe") return "manual";
  if (row.method === "pix") {
    const paid = row.paid_at ? new Date(row.paid_at).getTime() : Number.NaN;
    if (!Number.isFinite(paid) || now - paid > PIX_REFUND_DAYS * 86_400_000) return "pix_too_old";
  }
  return "stripe";
}

const when = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  });

const money = (cents: number) => formatBRL(Math.round(cents) / 100);

export function RefundRequests({
  siteId,
  refunds,
  onDone,
}: {
  siteId: string;
  refunds: RefundRow[];
  onDone: () => Promise<unknown>;
}) {
  const noteId = useId();
  const [open, setOpen] = useState<{ id: string; mode: "stripe" | "manual" } | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  if (refunds.length === 0) return null;
  const pending = refunds.some((row) => row.status === "requested");

  async function confirm(requestId: string, mode: "stripe" | "manual") {
    setBusy(true);
    setMessage(null);
    try {
      const answer = await adminPost<{ state?: string }>(
        `/api/admin/sites/${siteId}/decide`,
        mode === "stripe"
          ? { action: "refund_stripe", requestId }
          : { action: "refund_done", requestId, note: note.trim() },
      );
      setOpen(null);
      setNote("");
      await onDone();
      setMessage(
        mode === "manual"
          ? "Devolução registrada. O cliente foi avisado."
          : answer?.state === "succeeded" || answer?.state === "already"
            ? "Reembolso feito na Stripe. O cliente foi avisado."
            : "Reembolso pedido à Stripe e registrado; o dinheiro ainda está a caminho do cliente. O cliente foi avisado.",
      );
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Não foi possível salvar.");
    }
    setBusy(false);
  }

  const start = (id: string, mode: "stripe" | "manual") => {
    setMessage(null);
    setNote("");
    setOpen({ id, mode });
  };

  return (
    <section
      aria-labelledby="desistencia"
      className={`grid gap-4 rounded-xl border bg-card p-5 ${pending ? "border-destructive/40" : "border-input"}`}
    >
      <h2 id="desistencia" className="font-display text-[1.5rem]">
        Desistência e reembolsos
      </h2>
      {pending && (
        <p className="text-[0.9375rem]">
          {pendingRefundText(refunds)} <strong>agora</strong>.
        </p>
      )}
      <ul className="grid gap-3">
        {refunds.map((row) => {
          const route = refundRoute(row);
          const editing = open?.id === row.id ? open.mode : null;
          return (
            <li key={row.id} className="grid gap-3 rounded-lg border border-line p-4">
              <p className="text-[0.9375rem]">
                <span className="font-semibold">{money(row.amount_cents)}</span> ·{" "}
                {refundKindLabel(row.kind)} · pedido em {when(row.requested_at)} ·{" "}
                {row.status === "refunded"
                  ? `devolvido em ${row.resolved_at ? when(row.resolved_at) : "–"}`
                  : "a devolver"}
                {row.note ? ` · ${row.note}` : ""}
              </p>
              {row.status === "requested" && route === "pix_too_old" && (
                <p className="text-[0.9375rem]">
                  Pago por Pix há mais de {PIX_REFUND_DAYS} dias: a Stripe não devolve mais. Devolva
                  por transferência e marque como devolvido.
                </p>
              )}
              {row.status === "requested" &&
                (editing === "stripe" ? (
                  <div className="grid gap-3">
                    <p className="text-[0.9375rem]">
                      Devolver <strong>{money(row.amount_cents)}</strong> ao cliente pela Stripe, no
                      mesmo cartão ou na mesma conta do Pix? Não dá para desfazer.
                    </p>
                    <div className="flex flex-wrap gap-3">
                      <Button
                        size="lg"
                        className="h-auto min-h-12 py-3 text-center whitespace-normal"
                        aria-busy={busy || undefined}
                        disabled={busy}
                        onClick={() => void confirm(row.id, "stripe")}
                      >
                        {busy
                          ? "Reembolsando…"
                          : `Confirmar reembolso de ${money(row.amount_cents)}`}
                      </Button>
                      <Button
                        variant="ghost"
                        size="lg"
                        disabled={busy}
                        onClick={() => setOpen(null)}
                      >
                        Cancelar
                      </Button>
                    </div>
                  </div>
                ) : editing === "manual" ? (
                  <div className="grid gap-3">
                    <label htmlFor={noteId} className="text-[0.9375rem] font-semibold">
                      Nota (opcional: como e quando o valor foi devolvido)
                    </label>
                    <textarea
                      id={noteId}
                      value={note}
                      maxLength={1000}
                      rows={2}
                      onChange={(event) => setNote(event.target.value)}
                      className="rounded-lg border border-input bg-card p-3 text-base"
                    />
                    <div className="flex flex-wrap gap-3">
                      <Button
                        size="lg"
                        className="h-auto min-h-12 py-3 text-center whitespace-normal"
                        aria-busy={busy || undefined}
                        disabled={busy}
                        onClick={() => void confirm(row.id, "manual")}
                      >
                        {busy ? "Salvando…" : "Confirmar: valor devolvido"}
                      </Button>
                      <Button
                        variant="ghost"
                        size="lg"
                        disabled={busy}
                        onClick={() => setOpen(null)}
                      >
                        Cancelar
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-3">
                    {route === "stripe" && (
                      <Button
                        size="lg"
                        className="h-auto min-h-12 py-3 text-center whitespace-normal"
                        onClick={() => start(row.id, "stripe")}
                      >
                        Reembolsar na Stripe
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      size="lg"
                      className="h-auto min-h-12 py-3 text-center whitespace-normal"
                      onClick={() => start(row.id, "manual")}
                    >
                      {route === "stripe" ? "Já devolvi de outro jeito" : "Marcar como devolvido"}
                    </Button>
                  </div>
                ))}
            </li>
          );
        })}
      </ul>
      <p role="status" className="text-[0.9375rem] font-semibold empty:hidden">
        {message}
      </p>
    </section>
  );
}

"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

// A team action that changes something (E52): the first click asks, the second one acts, with
// "Cancelar" beside it. Used by "Hoje" and Sites > "Precisam de atenção".

export function ConfirmAction({
  label,
  run,
  onDone,
}: {
  label: string;
  run: () => Promise<unknown>;
  onDone?: () => void | Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function act() {
    setBusy(true);
    setMessage(null);
    try {
      await run();
      setConfirming(false);
      setMessage("Feito. A lista se atualiza.");
      await onDone?.();
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Não foi possível.");
    }
    setBusy(false);
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-2">
      {confirming ? (
        <>
          <Button
            size="sm"
            aria-busy={busy || undefined}
            disabled={busy}
            onClick={() => void act()}
            className="min-h-11"
          >
            {busy ? "Enviando…" : `Confirmar: ${label.toLowerCase()}`}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => setConfirming(false)}
            className="min-h-11"
          >
            Cancelar
          </Button>
        </>
      ) : (
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setMessage(null);
            setConfirming(true);
          }}
          className="min-h-11"
        >
          {label}
        </Button>
      )}
      <span role="status" className="text-[0.875rem] font-semibold empty:hidden">
        {message}
      </span>
    </span>
  );
}

"use client";

import {
  type Cost,
  formatCents,
  MAX_CENTS,
  type Priced,
  type PriceUnit,
  priceDigits,
  priceUnits,
} from "@brotasites/schema/v1.2";
import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Confirm, labelClass, OptionalBadge } from "./fields";

// E64: the price of one item. The client types digits, as on a card machine, and reads reais;
// "Sob consulta" is the honest answer of who works by quote. The free text of before stays in
// the draft and on the site until this is answered.

/**
 * The change to a row, asking for its price when the client touches an item that never had one
 * answered (`cost: null`, docs/form-flow.md). Where the trade shows no prices, nothing is asked.
 */
export function askingPrice<T extends Priced>(item: T, patch: Partial<T>, asks: boolean) {
  return asks && item.cost === undefined && !("cost" in patch) ? { ...patch, cost: null } : patch;
}

const unitLabels: Record<PriceUnit, string> = {
  kg: "por kg",
  hora: "por hora",
  unidade: "por unidade",
};

export function PriceField({
  item,
  onChange,
}: {
  item: Priced;
  onChange: (cost: Cost | null) => void;
}) {
  const id = useId();
  const { cost } = item;
  const quote = cost?.kind === "consulta";
  const value = cost?.kind === "valor" ? cost : { kind: "valor" as const, cents: 0 };
  const old = cost ? undefined : item.price?.trim();
  const set = (patch: Partial<typeof value>) => {
    const next = { ...value, ...patch };
    const empty = next.cents === 0 && !next.from && !next.unit;
    onChange(empty ? null : next);
  };

  return (
    <div className="grid gap-2">
      <label htmlFor={id} className={labelClass}>
        Preço {cost === undefined && <OptionalBadge />}
      </label>
      {!quote && (
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <div className="relative">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-ink-soft"
            >
              R$
            </span>
            <Input
              id={id}
              className="pl-10 tabular-nums"
              inputMode="numeric"
              autoComplete="off"
              placeholder="0,00"
              maxLength={formatCents(MAX_CENTS).length}
              value={value.cents > 0 ? formatCents(value.cents).slice(3) : ""}
              aria-describedby={old ? `${id}-old` : undefined}
              onChange={(event) => set({ cents: priceDigits(event.target.value) })}
            />
          </div>
          <select
            aria-label="Cobrado por"
            value={value.unit ?? ""}
            onChange={(event) =>
              set({ unit: (event.target.value || undefined) as PriceUnit | undefined })
            }
            className="h-13 rounded-lg border border-input bg-card px-3 text-base"
          >
            <option value="">valor único</option>
            {priceUnits.map((unit) => (
              <option key={unit} value={unit}>
                {unitLabels[unit]}
              </option>
            ))}
          </select>
        </div>
      )}
      {old && (
        <p id={`${id}-old`} className="text-sm text-ink-soft">
          No site está “{old}”. Preencha para trocar.
        </p>
      )}
      <div className="flex flex-wrap gap-x-6">
        {!quote && (
          <Confirm
            checked={value.from ?? false}
            onChange={(from) => set({ from: from || undefined })}
          >
            A partir de
          </Confirm>
        )}
        <Confirm checked={quote} onChange={(on) => onChange(on ? { kind: "consulta" } : null)}>
          Sob consulta
        </Confirm>
      </div>
    </div>
  );
}

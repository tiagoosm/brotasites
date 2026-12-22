"use client";

import { Plus, X } from "lucide-react";
import { useId, useRef } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

// Plain fields for questions that save as the client types (no submit validation).

/**
 * E59: the one mark for what may stay blank, inside the label so screen readers read it too.
 * It must match the validation: optional.test.ts compares the two.
 */
export function OptionalBadge() {
  return (
    <span className="shrink-0 rounded-full bg-table px-2 py-0.5 font-sans text-xs leading-4 font-medium text-ink-soft">
      Opcional
    </span>
  );
}

/** What stands next to a label: the name, and the badge when it may stay blank. */
export const labelClass =
  "flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.9375rem] font-semibold";

interface TextFieldProps {
  label: string;
  /** The answers still pass with this blank. */
  optional?: boolean;
  value: string | undefined;
  onChange: (value: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  maxLength: number;
  hint?: string;
  /** Message shown in place of the hint when the value cannot be used. */
  error?: string;
  multiline?: boolean;
  type?: React.HTMLInputTypeAttribute;
  autoComplete?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  className?: string;
}

/** A labeled field. Long texts show how much room is left once it starts to run out. */
export function TextField({
  label,
  optional = false,
  value = "",
  onChange,
  onBlur,
  placeholder,
  maxLength,
  hint,
  error,
  multiline = false,
  type = "text",
  autoComplete = "off",
  inputMode,
  className,
}: TextFieldProps) {
  const id = useId();
  const noteId = `${id}-note`;
  const left = maxLength - value.length;
  // Short fields (CEP, phone) never need a counter.
  const showCount = multiline || (maxLength > 40 && left <= 10);
  const note = error ?? hint;

  return (
    <div className={cn("grid gap-2", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className={labelClass}>
          {label} {optional && <OptionalBadge />}
        </label>
        {showCount && (
          <span
            className={cn("tag shrink-0", left <= 10 ? "text-destructive" : "text-ink-soft")}
            aria-hidden="true"
          >
            {value.length}/{maxLength}
          </span>
        )}
      </div>
      {multiline ? (
        <Textarea
          id={id}
          value={value}
          placeholder={placeholder}
          maxLength={maxLength}
          aria-describedby={note ? noteId : undefined}
          aria-invalid={error ? true : undefined}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
        />
      ) : (
        <Input
          id={id}
          type={type}
          value={value}
          placeholder={placeholder}
          maxLength={maxLength}
          autoComplete={autoComplete}
          inputMode={inputMode}
          aria-describedby={note ? noteId : undefined}
          aria-invalid={error ? true : undefined}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
        />
      )}
      {note && (
        <p id={noteId} className={cn("text-sm", error ? "text-destructive" : "text-ink-soft")}>
          {note}
        </p>
      )}
    </div>
  );
}

export function Confirm({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 text-[0.9375rem]">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 size-5 shrink-0 accent-[var(--color-leaf)]"
      />
      <span>{children}</span>
    </label>
  );
}

/** A card for one part of the site: its name, a short note and its fields. */
export function SectionCard({
  name,
  optional = false,
  note,
  children,
}: {
  name: string;
  /** The answers still pass with the whole block blank. */
  optional?: boolean;
  note?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <fieldset className="grid gap-5 rounded-xl border border-input bg-card p-5 sm:p-6">
      <legend className="sr-only">
        {name}
        {optional && " (opcional)"}
      </legend>
      <div aria-hidden="true" className="-mb-1 flex items-center gap-3">
        <span className="h-px w-5 shrink-0 bg-stem" />
        <span className="font-display text-[1.375rem] leading-tight">
          {name}{" "}
          {optional && (
            <span className="inline-block align-middle leading-none">
              <OptionalBadge />
            </span>
          )}
        </span>
      </div>
      {note && <div className="-mt-2 text-sm text-ink-soft">{note}</div>}
      {children}
    </fieldset>
  );
}

/**
 * A growing list (services, questions, testimonials). Each row gets a remove button and
 * focus moves to the new row's first field when one is added.
 */
export function ItemList<T>({
  items,
  max,
  itemName,
  addLabel,
  newItem,
  onChange,
  onRemove,
  renderItem,
}: {
  items: T[];
  max: number;
  /** Used in the row labels: "Serviço 2". */
  itemName: string;
  addLabel: string;
  newItem: () => T;
  onChange: (items: T[]) => void;
  /** A row was taken off: its file, if any, goes too. */
  onRemove?: (item: T) => void;
  renderItem: (item: T, update: (patch: Partial<T>) => void, index: number) => React.ReactNode;
}) {
  const listRef = useRef<HTMLOListElement>(null);
  // Rows have no ids of their own: a key per row keeps an upload under way with its own item
  // when a row above it is removed (E59).
  const keys = useRef<number[]>([]);
  const nextKey = useRef(0);
  while (keys.current.length < items.length) keys.current.push(nextKey.current++);
  keys.current.length = items.length;
  // Two uploads may end before the next render: each change starts from the last one.
  const rows = useRef(items);
  rows.current = items;
  const change = (next: T[]) => {
    rows.current = next;
    onChange(next);
  };

  function focusRow(index: number) {
    requestAnimationFrame(() => {
      listRef.current
        ?.querySelector<HTMLElement>(`[data-row="${index}"] :is(input, textarea)`)
        ?.focus();
    });
  }

  return (
    <div className="grid gap-3">
      <ol ref={listRef} className="grid gap-3">
        {items.map((item, index) => (
          <li
            key={keys.current[index]}
            data-row={index}
            className="grid gap-4 rounded-lg border border-border bg-paper p-4"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="tag text-stem">
                {itemName} {index + 1}
              </span>
              {items.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    keys.current.splice(index, 1);
                    onRemove?.(item);
                    change(rows.current.filter((_, i) => i !== index));
                    focusRow(Math.max(0, index - 1));
                  }}
                  aria-label={`Remover ${itemName.toLocaleLowerCase("pt-BR")} ${index + 1}`}
                  className="touch-target inline-flex size-8 items-center justify-center rounded-full text-ink-soft transition-colors duration-150 hover:bg-table hover:text-ink"
                >
                  <X aria-hidden="true" className="size-4" />
                </button>
              )}
            </div>
            {renderItem(
              item,
              (patch) =>
                change(rows.current.map((row, i) => (i === index ? { ...row, ...patch } : row))),
              index,
            )}
          </li>
        ))}
      </ol>
      {items.length < max ? (
        <button
          type="button"
          onClick={() => {
            change([...rows.current, newItem()]);
            focusRow(items.length);
          }}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-dashed border-line-strong text-[0.9375rem] font-semibold text-leaf-deep transition-colors duration-150 hover:border-leaf hover:bg-leaf-wash/50"
        >
          <Plus aria-hidden="true" className="size-4" />
          {addLabel}
        </button>
      ) : (
        <p className="text-sm text-ink-soft">Você chegou ao limite de {max}.</p>
      )}
    </div>
  );
}

"use client";

import { categories, familyInfo, searchCategories } from "@brotasites/schema/v1.2";
import { Check, Search } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { chipClass } from "@/components/shared/chip";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { CategoryRequest } from "./category-request";

// The searchable category list of step 1 (docs/categories.md): type part of the name, a synonym
// or a near miss, and pick from the matches. Native radio buttons, so keyboards and screen
// readers work as expected. "Não achei o meu" (E56) opens the free-text request.

const MAX_SHOWN = 12;
const EXAMPLES = 3;

export function CategorySearch({
  siteId,
  value,
  label,
  onChange,
  invalid,
}: {
  siteId: string;
  value: string | undefined;
  /** The client's own words for the type, kept from "Não achei o meu". */
  label?: string;
  onChange: (id: string, label?: string) => void;
  invalid?: boolean;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [asking, setAsking] = useState(false);
  // Where focus goes once the panel closes: the button that opened it, or the search after a
  // confirmed answer (the panel's buttons disappear with it).
  const [focusAfter, setFocusAfter] = useState<"button" | "search" | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const askRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (asking || !focusAfter) return;
    (focusAfter === "search" ? searchRef : askRef).current?.focus();
    setFocusAfter(null);
  }, [asking, focusAfter]);
  const selected = categories.find((category) => category.id === value);
  const matches = useMemo(() => searchCategories(query, { limit: MAX_SHOWN }), [query]);
  const examples = useMemo(
    () =>
      selected
        ? categories
            .filter((c) => c.family === selected.family && c.id !== selected.id)
            .slice(0, EXAMPLES)
            .map((c) => c.label)
        : [],
    [selected],
  );

  return (
    <div className="grid gap-3">
      <label htmlFor={id} className="text-[0.9375rem] font-semibold">
        Tipo de negócio
      </label>
      {selected && (
        <div className="grid gap-1 text-[0.9375rem]">
          <p className="flex flex-wrap items-center gap-2">
            <span className={chipClass({ checked: true })}>
              <Check aria-hidden="true" className="size-3.5" strokeWidth={2.5} />
              {label ?? selected.label}
            </span>
            <span className="text-ink-soft">
              {label ? `${selected.label} · ` : ""}
              {familyInfo[selected.family].label}
            </span>
          </p>
          {examples.length > 0 && (
            <p className="text-sm text-ink-soft">Na mesma família: {examples.join(", ")}.</p>
          )}
        </div>
      )}
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-soft"
        />
        <Input
          ref={searchRef}
          id={id}
          type="search"
          value={query}
          placeholder={selected ? "Buscar outro tipo" : "Ex.: padaria, barbearia, muay thai"}
          autoComplete="off"
          aria-invalid={invalid || undefined}
          className="pl-9"
          onChange={(event) => {
            setQuery(event.target.value);
            setAsking(false);
          }}
        />
      </div>
      {query.trim() !== "" && !asking && (
        <fieldset className="grid gap-2">
          <legend className="sr-only">Resultados da busca</legend>
          {matches.length === 0 ? (
            <p className="text-sm text-ink-soft">
              Nenhum tipo com esse nome. Tente outra palavra ou use "Não achei o meu".
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {matches.map((category) => (
                <label
                  key={category.id}
                  className={cn(
                    chipClass({ checked: category.id === value }),
                    "touch-target cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-leaf",
                  )}
                >
                  <input
                    type="radio"
                    name={`${id}-results`}
                    value={category.id}
                    checked={category.id === value}
                    onChange={() => {
                      onChange(category.id);
                      setQuery("");
                    }}
                    className="sr-only"
                  />
                  <span>{category.label}</span>
                  <span className="text-xs font-normal text-ink-soft">
                    {familyInfo[category.family].label}
                  </span>
                </label>
              ))}
            </div>
          )}
        </fieldset>
      )}
      {asking ? (
        <CategoryRequest
          siteId={siteId}
          onClose={() => {
            setAsking(false);
            setFocusAfter("button");
          }}
          onConfirm={(categoryId, typed) => {
            onChange(categoryId, typed);
            setAsking(false);
            setFocusAfter("search");
            setQuery("");
          }}
        />
      ) : (
        <button
          ref={askRef}
          type="button"
          className="touch-target justify-self-start text-sm font-semibold text-leaf-deep underline underline-offset-4"
          onClick={() => setAsking(true)}
        >
          Não achei o meu
        </button>
      )}
    </div>
  );
}

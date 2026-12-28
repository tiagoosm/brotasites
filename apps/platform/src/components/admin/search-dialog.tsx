"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { adminPost } from "@/lib/admin/client";
import { type SearchResult, searchTerm } from "@/lib/admin/search";

// The team's global search (E52): Ctrl/Cmd+K anywhere in the panel (again to close), or the search button. A
// native dialog (focus kept inside, Esc closes and focus returns to what opened it), a combobox
// with arrow keys and Enter. No animation: it opens many times a day.

const groupLabels: Record<SearchResult["group"], string> = {
  site: "Sites",
  account: "Contas",
  domain: "Domínios",
};

interface Answer {
  results: SearchResult[];
  unreadable: string[];
}

export function useSearchShortcut(toggle: () => void) {
  // Listening from the panel's first paint: a plain effect came a moment later, and a shortcut
  // typed right as the panel showed was lost.
  useLayoutEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);
}

export function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [query, setQuery] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  const [active, setActive] = useState(0);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) {
      element.showModal();
      input.current?.select();
    }
    if (!open && element.open) element.close();
  }, [open]);

  // Waits 200ms after the last key; a newer search replaces an older answer.
  useEffect(() => {
    const term = searchTerm(query);
    // An answer belongs to its query: never show (or open) the results of an older one.
    setAnswer(null);
    if (!term) {
      setState("idle");
      return;
    }
    setState("busy");
    let current = true;
    const timer = window.setTimeout(() => {
      adminPost<Answer>("/api/admin/search", { q: query }).then(
        (body) => {
          if (!current) return;
          setAnswer(body);
          setActive(0);
          setState("idle");
        },
        () => current && setState("error"),
      );
    }, 200);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [query]);

  const results = answer?.results ?? [];

  function go(result: SearchResult | undefined) {
    if (!result) return;
    onClose();
    router.push(result.href);
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((index) => Math.min(results.length - 1, index + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => Math.max(0, index - 1));
    } else if (event.key === "Escape") {
      // A search field's first Esc only clears the text (Chrome): close at once instead.
      event.preventDefault();
      onClose();
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (state === "idle") go(results[active]);
    }
  }

  const term = searchTerm(query);

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: a click on the backdrop only; Esc closes the native dialog
    <dialog
      ref={dialog}
      aria-label="Buscar no painel"
      onClose={onClose}
      onClick={(event) => event.target === dialog.current && onClose()}
      className="mx-auto mt-[10dvh] w-[min(40rem,calc(100vw-2rem))] rounded-2xl border border-line bg-card p-0 text-ink shadow-xl backdrop:bg-ink/40"
    >
      <div className="flex items-center gap-3 border-b border-line px-4">
        <Search aria-hidden="true" className="size-5 shrink-0 text-ink-soft" />
        <input
          ref={input}
          type="search"
          role="combobox"
          aria-expanded={results.length > 0}
          aria-controls={listId}
          aria-activedescendant={results[active] ? `${listId}-${active}` : undefined}
          aria-label="Buscar sites, contas e domínios"
          placeholder="Site, e-mail ou domínio"
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={onKeyDown}
          className="h-14 w-full bg-transparent text-base outline-none placeholder:text-ink-soft"
        />
        <kbd className="hidden shrink-0 rounded border border-line px-1.5 py-0.5 font-mono text-[0.75rem] text-ink-soft sm:block">
          Esc
        </kbd>
      </div>

      <div className="max-h-[60dvh] overflow-y-auto p-2">
        <p role="status" className="px-3 py-2 text-[0.875rem] text-ink-soft empty:hidden">
          {!term
            ? "Digite pelo menos 2 letras."
            : state === "busy"
              ? "Buscando…"
              : state === "error"
                ? "A busca falhou. Tente de novo."
                : answer?.unreadable.length
                  ? `Não deu para ler: ${answer.unreadable.join(", ")}. O resultado pode estar incompleto.`
                  : answer && results.length === 0
                    ? "Nada encontrado."
                    : ""}
        </p>
        <div id={listId} role="listbox" aria-label="Resultados" className="grid gap-1">
          {(["site", "account", "domain"] as const).map((group) => {
            const rows = results
              .map((result, index) => ({ result, index }))
              .filter(({ result }) => result.group === group);
            if (rows.length === 0) return null;
            return (
              // biome-ignore lint/a11y/useSemanticElements: an ARIA group inside a listbox; a fieldset is for form fields
              <div key={group} role="group" aria-labelledby={`${listId}-${group}`}>
                <p
                  id={`${listId}-${group}`}
                  className="tag px-3 pt-3 pb-1 text-[0.6875rem] text-stem"
                >
                  {groupLabels[group]}
                </p>
                {rows.map(({ result, index }) => (
                  // biome-ignore lint/a11y/useKeyWithClickEvents: the keyboard moves through the options from the field (combobox, aria-activedescendant)
                  <div
                    key={result.id}
                    id={`${listId}-${index}`}
                    role="option"
                    tabIndex={-1}
                    aria-selected={index === active}
                    onMouseMove={() => setActive(index)}
                    onClick={() => go(result)}
                    className="grid min-h-11 cursor-pointer gap-0.5 rounded-lg px-3 py-2 aria-selected:bg-leaf-wash"
                  >
                    <span className="font-semibold break-all">{result.title}</span>
                    {result.detail && (
                      <span className="text-[0.8125rem] text-ink-soft">{result.detail}</span>
                    )}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </dialog>
  );
}

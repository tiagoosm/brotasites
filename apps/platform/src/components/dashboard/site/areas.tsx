"use client";

import type { LucideIcon } from "lucide-react";
import { ChevronDown } from "lucide-react";
import { Fragment } from "react";
import { cn } from "@/lib/utils";

// The areas of a site's page (E59 PR 5): a row of tabs on wide screens, a list that opens in
// place on phones. One set of buttons and panels for both, one area open at a time.

export type AreaId = "editar" | "dominio" | "plano" | "historico";

export interface Area {
  id: AreaId;
  name: string;
  icon: LucideIcon;
  content: React.ReactNode;
}

export function Areas({
  areas,
  open,
  onOpen,
}: {
  areas: Area[];
  open: AreaId;
  onOpen: (id: AreaId) => void;
}) {
  return (
    <div className="grid gap-2 md:flex md:flex-wrap md:gap-x-1 md:gap-y-0">
      {areas.map(({ id, name, icon: Icon, content }) => {
        const active = id === open;
        return (
          <Fragment key={id}>
            <h2 className="contents">
              <button
                type="button"
                id={`area-${id}`}
                aria-expanded={active}
                aria-controls={`area-${id}-painel`}
                onClick={() => onOpen(id)}
                className={cn(
                  "flex min-h-13 scroll-mt-6 items-center gap-3 rounded-xl border px-4 text-left font-sans text-base font-semibold transition-colors duration-150 outline-none focus-visible:ring-4 focus-visible:ring-leaf/30 md:min-h-12 md:rounded-b-none md:border-0 md:border-b-2 md:px-4",
                  active
                    ? "border-input bg-card text-ink md:border-leaf md:bg-transparent"
                    : "border-border text-ink-soft hover:text-ink md:border-line",
                )}
              >
                <Icon
                  aria-hidden="true"
                  strokeWidth={1.75}
                  className={cn("size-5 shrink-0", active && "text-leaf-deep")}
                />
                {name}
                <ChevronDown
                  aria-hidden="true"
                  className={cn(
                    "ml-auto size-4 transition-transform duration-150 ease-out md:hidden",
                    active && "rotate-180",
                  )}
                />
              </button>
            </h2>
            {/* Hidden, not unmounted: a panel being edited keeps what was typed. */}
            <section
              id={`area-${id}-painel`}
              aria-labelledby={`area-${id}`}
              hidden={!active}
              className="min-w-0 py-4 md:order-1 md:basis-full md:py-8"
            >
              {content}
            </section>
          </Fragment>
        );
      })}
    </div>
  );
}

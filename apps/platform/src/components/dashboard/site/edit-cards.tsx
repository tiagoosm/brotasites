"use client";

import { formatPhone } from "@brotasites/schema";
import {
  type AnySiteConfig,
  type EditArea,
  type FormDraft,
  itemPhotos,
  planPages,
  textFields,
} from "@brotasites/schema/v1.3";
import {
  ChevronRight,
  Clock,
  Files,
  Images,
  ListChecks,
  type LucideIcon,
  Palette,
  Phone,
  Type,
} from "lucide-react";
import { useEffect, useRef } from "react";
import type { FormAccount } from "@/lib/form-store";
import { editing } from "@/lib/site-edits";
import type { SiteWithDraft } from "@/lib/sites";
import { cn } from "@/lib/utils";
import { EditPanel } from "./edit-panel";

// "Editar": one card per thing the client wants to change, each with its state now. A card opens
// a panel in its place with only those fields.

const cards: { id: EditArea; name: string; icon: LucideIcon }[] = [
  { id: "textos", name: "Textos", icon: Type },
  { id: "fotos", name: "Fotos", icon: Images },
  { id: "contato", name: "Contato", icon: Phone },
  { id: "horarios", name: "Horários", icon: Clock },
  { id: "itens", name: "Itens", icon: ListChecks },
  { id: "cores", name: "Cores e logo", icon: Palette },
  { id: "paginas", name: "Páginas", icon: Files },
];
export const areaNames = Object.fromEntries(cards.map(({ id, name }) => [id, name])) as Record<
  EditArea,
  string
>;

const count = (n: number, one: string, many: string) =>
  n === 0
    ? `${["foto", "página"].includes(one) ? "Nenhuma" : "Nenhum"} ${one}`
    : `${n} ${n === 1 ? one : many}`;

/** The state of each area now, in a few words. */
export function areaState(id: EditArea, draft: FormDraft, config: AnySiteConfig | null): string {
  const { contact = {}, content = {} } = draft;
  const named = (rows: { name?: string }[] | undefined) =>
    (rows ?? []).filter((row) => row?.name?.trim()).length;
  switch (id) {
    case "textos":
      return config ? count(textFields(config).length, "texto", "textos") : "Sobre o negócio";
    case "fotos":
      return count((content.photos ?? []).length + itemPhotos(content).length, "foto", "fotos");
    case "contato":
      if (contact.whatsapp) return `WhatsApp ${formatPhone(contact.whatsapp)}`;
      return contact.phone ? formatPhone(contact.phone) : (contact.email ?? "Nenhum canal");
    case "horarios": {
      const hours = contact.openingHours;
      if (hours?.mode === "always") return "Aberto 24 horas";
      if (hours?.mode === "byAppointment") return "Com hora marcada";
      const days = new Set((hours?.rules ?? []).flatMap((rule) => rule.days)).size;
      return count(days, "dia por semana", "dias por semana");
    }
    case "itens":
      return count(
        named(content.services) +
          named(content.team) +
          named(content.courses) +
          Object.values(content.catalog ?? {}).reduce((sum, rows) => sum + named(rows), 0),
        "item",
        "itens",
      );
    case "cores":
      return draft.brand?.logoAsset ? "Com logo" : "Sem logo";
    case "paginas":
      return count(
        config?.schemaVersion === "1.3"
          ? planPages(config).filter((page) => page.mode === "page").length
          : 1,
        "página",
        "páginas",
      );
  }
}

export function EditCards({
  site,
  account,
  config,
  open,
  onOpen,
  onSaved,
}: {
  site: SiteWithDraft;
  account: FormAccount;
  config: AnySiteConfig | null;
  open: EditArea | null;
  onOpen: (id: EditArea | null) => void;
  /** With the answers just saved: the next panel opens from them. */
  onSaved: (draft: FormDraft) => void;
}) {
  const pending = new Set(site.draft.edits?.pending ?? []);
  // Closing a panel gives the focus back to its card.
  const last = useRef<EditArea | null>(null);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (!open && last.current) {
      list.current?.querySelector<HTMLElement>(`#editar-${last.current}`)?.focus();
    }
    last.current = open;
  }, [open]);

  if (open) {
    return (
      <EditPanel
        key={open}
        area={open}
        title={areaNames[open]}
        site={site}
        account={account}
        config={config}
        opened={editing(open, site.draft, config)}
        onClose={(saved) => {
          if (saved) onSaved(saved);
          onOpen(null);
        }}
      />
    );
  }
  return (
    <ul ref={list} className="grid gap-3 sm:grid-cols-2">
      {cards.map(({ id, name, icon: Icon }) => (
        <li key={id} className="sm:last:odd:col-span-2">
          <button
            type="button"
            id={`editar-${id}`}
            onClick={() => onOpen(id)}
            className="grid min-h-19 w-full scroll-mt-6 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 rounded-xl border border-input bg-card px-4 py-3 text-left transition-[border-color,transform] duration-150 ease-out outline-none hover:border-line-strong focus-visible:ring-4 focus-visible:ring-leaf/30 active:scale-[0.98]"
          >
            <Icon aria-hidden="true" strokeWidth={1.75} className="size-6 text-leaf-deep" />
            <span className="grid min-w-0 gap-0.5">
              <span className="text-[1.0625rem] font-semibold">{name}</span>
              <span
                className={cn(
                  "text-sm break-words",
                  pending.has(id) ? "font-semibold text-leaf-deep" : "text-ink-soft",
                )}
              >
                {pending.has(id) ? "Mudou, não publicada" : areaState(id, site.draft, config)}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 text-sm font-semibold text-leaf-deep">
              Mudar
              <ChevronRight aria-hidden="true" className="size-4" />
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

"use client";

import {
  BadgeCheck,
  CalendarCheck,
  ChartLine,
  Cog,
  Ellipsis,
  ExternalLink,
  Gauge,
  Globe,
  LayoutGrid,
  LogOut,
  Search,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { adminSections, MOBILE_PRIMARY, sectionOf } from "@/lib/admin/nav";
import { PLATFORM_URL } from "@/lib/site-url";
import { SearchDialog, useSearchShortcut } from "./search-dialog";
import { SubTabs } from "./ui";

// The team panel's frame (E52): it takes the whole screen, with a side menu in ink from 1024px
// (the team's own frame, as its sign-in) that stays while the page scrolls, a bottom bar on
// phones and tablets with four sections and "Mais", the section's sub-tabs over the page, and
// the global search (Ctrl/Cmd+K). The way back to the site and "Sair" are at the menu's foot and
// in "Mais". No motion: it is used all day.

const icons: Record<string, typeof CalendarCheck> = {
  hoje: CalendarCheck,
  sites: LayoutGrid,
  servicos: Gauge,
  clientes: Users,
  qualidade: BadgeCheck,
  analises: ChartLine,
  dominios: Globe,
  sistema: Cog,
};

const sideItem =
  "flex min-h-11 items-center gap-3 rounded-lg px-3 text-[0.9375rem] font-semibold text-paper/80 transition-colors hover:bg-paper/10 hover:text-paper aria-[current=page]:bg-paper aria-[current=page]:text-ink";

export function AdminShell({
  notice,
  children,
}: {
  notice?: React.ReactNode;
  children: React.ReactNode;
}) {
  const path = usePathname();
  const current = sectionOf(path);
  const [searching, setSearching] = useState(false);
  const [more, setMore] = useState(false);
  const openSearch = useCallback(() => {
    setMore(false);
    setSearching(true);
  }, []);
  const toggleSearch = useCallback(() => {
    setMore(false);
    setSearching((open) => !open);
  }, []);
  useSearchShortcut(toggleSearch);
  // "⌘ K" on a Mac, "Ctrl K" elsewhere (read after the first paint: the server cannot know).
  const [shortcut, setShortcut] = useState("Ctrl K");
  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.platform)) setShortcut("⌘ K");
  }, []);

  return (
    <div className="min-h-dvh bg-paper lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 overflow-y-auto overscroll-contain bg-ink px-3 py-6 text-paper lg:flex">
        <button
          type="button"
          onClick={openSearch}
          className="flex min-h-11 items-center gap-2 whitespace-nowrap rounded-lg border border-paper/20 px-3 text-left text-[0.9375rem] text-paper/80 transition-colors hover:border-paper/40 hover:text-paper"
        >
          <Search aria-hidden="true" className="size-4 shrink-0" />
          <span className="flex-1">Buscar no painel</span>
          <kbd className="font-mono text-[0.75rem] text-paper/60">{shortcut}</kbd>
        </button>
        <nav aria-label="Área da equipe">
          <ul className="grid gap-1">
            {adminSections.map((section) => {
              const Icon = icons[section.id] ?? LayoutGrid;
              return (
                <li key={section.id}>
                  <Link
                    href={section.href}
                    aria-current={current?.id === section.id ? "page" : undefined}
                    className={sideItem}
                  >
                    <Icon aria-hidden="true" className="size-[1.125rem] shrink-0" />
                    {section.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <WayOut className="mt-auto border-t border-paper/15 pt-4" itemClassName={sideItem} />
      </aside>

      <main className="mx-auto w-full max-w-[72rem] px-5 pt-6 pb-28 sm:px-8 lg:pb-20">
        <div className="mb-6 flex items-center justify-between gap-3 lg:hidden">
          <p className="tag text-[0.6875rem] text-stem">Equipe</p>
          <button
            type="button"
            onClick={openSearch}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line-strong bg-card px-4 text-[0.9375rem] font-semibold"
          >
            <Search aria-hidden="true" className="size-4" />
            Buscar no painel
          </button>
        </div>
        {notice}
        {current && <SubTabs pages={current.pages} path={path} />}
        {children}
      </main>

      <nav
        aria-label="Área da equipe"
        data-admin-bar=""
        className="fixed inset-x-0 bottom-0 z-30 border-t border-paper/10 bg-ink pb-[env(safe-area-inset-bottom)] text-paper lg:hidden"
      >
        <ul className="grid grid-cols-5">
          {adminSections
            .filter((section) => MOBILE_PRIMARY.includes(section.id))
            .map((section) => {
              const Icon = icons[section.id] ?? LayoutGrid;
              return (
                <li key={section.id}>
                  <Link
                    href={section.href}
                    aria-current={current?.id === section.id ? "page" : undefined}
                    className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-[0.75rem] font-semibold text-paper/70 aria-[current=page]:bg-paper/10 aria-[current=page]:text-paper"
                  >
                    <Icon aria-hidden="true" className="size-5" />
                    {section.label}
                  </Link>
                </li>
              );
            })}
          <li>
            <button
              type="button"
              aria-haspopup="dialog"
              aria-current={current && !MOBILE_PRIMARY.includes(current.id) ? "page" : undefined}
              onClick={() => setMore(true)}
              className="flex min-h-14 w-full flex-col items-center justify-center gap-0.5 text-[0.75rem] font-semibold text-paper/70 aria-[current=page]:bg-paper/10 aria-[current=page]:text-paper"
            >
              <Ellipsis aria-hidden="true" className="size-5" />
              Mais
            </button>
          </li>
        </ul>
      </nav>

      <MoreSheet open={more} onClose={() => setMore(false)} currentId={current?.id} />
      <SearchDialog open={searching} onClose={() => setSearching(false)} />
    </div>
  );
}

function MoreSheet({
  open,
  onClose,
  currentId,
}: {
  open: boolean;
  onClose: () => void;
  currentId?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);
  const rest = adminSections.filter((section) => !MOBILE_PRIMARY.includes(section.id));
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: a click on the backdrop only; Esc closes the native dialog
    <dialog
      ref={dialog}
      aria-label="Mais seções"
      onClose={onClose}
      onClick={(event) => event.target === dialog.current && onClose()}
      className="mt-auto mb-0 w-full max-w-none rounded-t-2xl bg-card p-0 text-ink backdrop:bg-ink/40"
    >
      <div className="flex items-center justify-between border-b border-line px-5 py-2">
        <p className="font-semibold">Mais seções</p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          className="inline-flex size-11 items-center justify-center rounded-full"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
      </div>
      <ul className="grid gap-1 p-3">
        {rest.map((section) => {
          const Icon = icons[section.id] ?? LayoutGrid;
          return (
            <li key={section.id}>
              <Link
                href={section.href}
                onClick={onClose}
                aria-current={currentId === section.id ? "page" : undefined}
                className="flex min-h-12 items-center gap-3 rounded-lg px-3 font-semibold aria-[current=page]:bg-leaf-wash"
              >
                <Icon aria-hidden="true" className="size-5 text-stem" />
                {section.label}
              </Link>
            </li>
          );
        })}
      </ul>
      <WayOut
        className="border-t border-line p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
        itemClassName="flex min-h-12 items-center gap-3 rounded-lg px-3 font-semibold"
      />
    </dialog>
  );
}

/** Out of the panel: the platform's own address (also from the team's host) and "Sair". */
function WayOut({ className, itemClassName }: { className: string; itemClassName: string }) {
  return (
    <div className={className}>
      <a href={PLATFORM_URL} className={itemClassName}>
        <ExternalLink aria-hidden="true" className="size-[1.125rem] shrink-0" />
        Voltar ao site
      </a>
      {/* On the team's host "/" leads to its own sign-in; on the platform's, to the home page. */}
      <form action="/auth/sair" method="post">
        <input type="hidden" name="voltar" value="/" />
        <button type="submit" className={`${itemClassName} w-full text-left`}>
          <LogOut aria-hidden="true" className="size-[1.125rem] shrink-0" />
          Sair
        </button>
      </form>
    </div>
  );
}

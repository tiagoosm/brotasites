import Link from "next/link";
import { isUnder } from "@/lib/admin/nav";
import { cn } from "@/lib/utils";

// The team panel's one visual pattern (E52): a page header, sub-tabs, cards and the empty and
// error states. Every admin page builds on these instead of inventing its own; loading uses the
// shared skeleton (components/shared/page-state, Loading).

export function AdminPage({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-2">
          <h1 className="font-display text-[2.25rem] leading-[1.05] sm:text-[2.5rem]">{title}</h1>
          {description && (
            <p className="max-w-[60ch] text-[0.9375rem] text-ink-soft">{description}</p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
      </header>
      {children}
    </div>
  );
}

/**
 * A section's pages, under the shell (only when the section has more than one). On a phone they
 * take a second line instead of hiding past the edge.
 */
export function SubTabs({
  pages,
  path,
}: {
  pages: { href: string; label: string }[];
  path: string;
}) {
  if (pages.length < 2) return null;
  // The longest match wins, so "/admin/sites/no-ar" marks "No ar" and not two tabs at once.
  const current = [...pages]
    .filter((page) => isUnder(path, page.href))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <nav
      aria-label="Páginas desta seção"
      className="mb-8 flex flex-wrap gap-x-6 border-b border-line whitespace-nowrap"
    >
      {pages.map((page) => (
        <Link
          key={page.href}
          href={page.href}
          aria-current={page.href === current ? "page" : undefined}
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center border-b-2 border-transparent text-[0.9375rem] font-semibold text-ink-soft transition-colors hover:text-ink aria-[current=page]:border-leaf-deep aria-[current=page]:text-ink"
        >
          {page.label}
        </Link>
      ))}
    </nav>
  );
}

export function Card({
  className,
  children,
  as: Tag = "div",
  labelledBy,
}: {
  className?: string;
  children: React.ReactNode;
  as?: "div" | "li" | "section" | "article";
  /** The id of the card's heading, so a section card is a named region. */
  labelledBy?: string;
}) {
  return (
    <Tag
      aria-labelledby={labelledBy}
      className={cn("rounded-xl border border-line bg-card p-4 sm:p-5", className)}
    >
      {children}
    </Tag>
  );
}

export function EmptyState({ title, text }: { title: string; text?: string }) {
  return (
    <div className="grid justify-items-start gap-1 rounded-xl border border-dashed border-line-strong p-6">
      <p className="font-semibold">{title}</p>
      {text && <p className="text-[0.9375rem] text-ink-soft">{text}</p>}
    </div>
  );
}

export function ErrorState({
  title = "Não foi possível carregar.",
  text,
  onRetry,
}: {
  title?: string;
  text?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="grid justify-items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/5 p-5"
    >
      <p className="font-semibold text-destructive">{title}</p>
      {text && <p className="text-[0.9375rem]">{text}</p>}
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="touch-target font-semibold text-leaf-deep underline underline-offset-4"
        >
          Tentar de novo
        </button>
      )}
    </div>
  );
}

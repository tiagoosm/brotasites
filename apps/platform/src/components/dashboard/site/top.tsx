"use client";

import { Check, Copy, ExternalLink, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Top, TopAction } from "@/lib/site-top";
import { Shot } from "./directions";

const working: Record<Exclude<TopAction["kind"], "link">, string> = {
  approve: "Aprovando…",
  rebuild: "Pedindo…",
  online: "Recolocando…",
};

/** Where the site is, its address and the one main action of the moment. */
export function SiteTop({
  name,
  top,
  thumb,
  preview,
  acting,
  disabled,
  onAct,
  onGo,
}: {
  name: string;
  top: Top;
  /** The chosen look's picture; undefined before there is one. */
  thumb?: string;
  /** The finished version, on its private address. */
  preview: string | null;
  acting: string | null;
  disabled: boolean;
  onAct: (kind: Exclude<TopAction["kind"], "link">) => void;
  /** Shows the part of the page an address like "#renovacao" names. */
  onGo: (hash: string) => void;
}) {
  const { action } = top;
  return (
    <header className="grid gap-4">
      <Link
        href="/meus-sites"
        className="touch-target justify-self-start text-sm font-semibold text-leaf-deep underline-offset-4 hover:underline"
      >
        ← Meus sites
      </Link>
      <div className="grid gap-5 rounded-xl border border-input bg-card p-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-8 sm:p-6">
        {thumb && (
          <Shot
            url={thumb}
            alt={`Visual do site ${name}`}
            className="aspect-[1280/800] w-full sm:order-1 sm:w-72"
          />
        )}
        <div className="grid min-w-0 justify-items-start gap-4">
          <div className="grid gap-2">
            <h1 className="font-display text-[2rem] leading-[1.08] break-words sm:text-[2.5rem]">
              {name}
            </h1>
            <div role="status" className="grid gap-1">
              <p className="flex items-center gap-2 text-[1.0625rem] font-semibold">
                {top.busy && (
                  <LoaderCircle aria-hidden="true" className="size-4 animate-spin text-leaf" />
                )}
                {top.label}
              </p>
              <p className="max-w-[48ch] text-[0.9375rem] text-ink-soft">{top.text}</p>
            </div>
          </div>
          {top.address && <Address url={top.address} />}
          {(action || preview) && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
              {action?.kind === "link" ? (
                <Button asChild size="lg">
                  {action.href.startsWith("#") ? (
                    <a href={action.href} onClick={() => onGo(action.href)}>
                      {action.label}
                    </a>
                  ) : (
                    <Link href={action.href}>{action.label}</Link>
                  )}
                </Button>
              ) : (
                action && (
                  <Button
                    type="button"
                    size="lg"
                    aria-busy={acting === action.kind || undefined}
                    disabled={disabled}
                    onClick={() => onAct(action.kind)}
                  >
                    {acting === action.kind ? working[action.kind] : action.label}
                  </Button>
                )
              )}
              {preview && (
                <a
                  href={preview}
                  target="_blank"
                  rel="noreferrer"
                  className="touch-target inline-flex items-center gap-2 font-semibold text-leaf-deep underline underline-offset-4"
                >
                  Ver o site pronto
                  <ExternalLink aria-hidden="true" className="size-4" />
                  <span className="sr-only">(abre em outra aba)</span>
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

function Address({ url }: { url: string }) {
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const shown = url.replace("https://", "");
  return (
    <div className="flex w-full flex-wrap items-center gap-x-4 gap-y-2">
      <span className="min-w-0 font-mono text-[0.9375rem] break-all">{shown}</span>
      <span className="flex gap-2">
        <Button asChild variant="outline" className="h-11">
          <a href={url} target="_blank" rel="noopener">
            Ver
            <ExternalLink aria-hidden="true" />
            <span className="sr-only">o site no ar (abre em outra aba)</span>
          </a>
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-11"
          onClick={() =>
            navigator.clipboard
              .writeText(url)
              .then(() => setCopied("yes"))
              .catch(() => setCopied("no"))
          }
        >
          {copied === "yes" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          {copied === "yes" ? "Copiado" : "Copiar"}
          <span className="sr-only"> o endereço</span>
        </Button>
      </span>
      <span role="status" className="text-sm text-ink-soft empty:hidden">
        {copied === "no" ? "Não deu para copiar. Selecione o endereço e copie." : ""}
      </span>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { RedoPanel } from "@/components/dashboard/redo-panel";
import { Button } from "@/components/ui/button";
import { brandNote, holdsBrandColors, yourColors } from "@/lib/brand-colors";
import { extraRoundRule, nextRoundAt, redoUsage } from "@/lib/limits-copy";
import {
  chooseDirection,
  type DirectionRow,
  type DirectionsQuota,
  directionLabels,
  requestDirections,
  type SiteWithDraft,
} from "@/lib/sites";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

// Choosing one of the 3 looks, on the site's page, and asking for 3 others.

const directionNotes: Record<DirectionRow["direction"], string> = {
  "fiel-a-marca": "Segue de perto as suas cores e o seu jeito.",
  evolucao: "Parte da sua marca e dá um passo além.",
  contraste: "Um caminho diferente, para comparar.",
};

export function Directions({
  site,
  directions,
  renders,
  quota,
  acting,
  act,
}: {
  site: SiteWithDraft;
  directions: DirectionRow[];
  renders: Record<string, string>;
  quota: DirectionsQuota | null;
  /** The action running on the page, if any. */
  acting: string | null;
  act: (name: string, run: () => Promise<void>) => Promise<void>;
}) {
  // E41: "Nenhuma serviu" opens "O que você não gostou?" before the round is spent.
  const [redoOpen, setRedoOpen] = useState(false);
  // The next round opens later (E24): the button says why instead of failing on click.
  const waitUntil =
    quota?.availableAt && new Date(quota.availableAt) > new Date()
      ? new Date(quota.availableAt)
      : null;
  const supabase = getBrowserSupabase();
  const drawn = directions.some((direction) => direction.sentence);
  return (
    <section aria-labelledby="direcoes" className="grid gap-6">
      <div className="grid gap-2">
        <h2 id="direcoes" className="font-display text-[1.75rem] leading-tight">
          As 3 direções
        </h2>
        <p className="text-[0.9375rem] text-ink-soft">
          {drawn
            ? "Cada uma mostra o começo do seu site. A escolhida vira a página inicial inteira; textos, fotos e contato ainda mudam."
            : "A escolhida fixa cores, letras e formas. Textos, fotos e contato ainda mudam."}
        </p>
      </div>
      <ul className="grid gap-5 md:grid-cols-3">
        {directions.map((direction) => (
          <DirectionCard
            key={direction.id}
            direction={direction}
            brandColors={site.draft.brand?.brandColors ?? []}
            renders={renders}
            busy={acting !== null}
            choosing={acting === direction.id}
            onChoose={() =>
              act(direction.id, async () => {
                if (supabase) await chooseDirection(supabase, site.id, direction.id);
              })
            }
          />
        ))}
      </ul>
      <div className="grid gap-3">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Button
            variant="outline"
            size="lg"
            disabled={acting !== null || waitUntil !== null}
            aria-describedby="refazer-info"
            aria-expanded={redoOpen}
            aria-controls="refazer-motivo"
            onClick={() => setRedoOpen((open) => !open)}
          >
            Nenhuma serviu: criar outras 3
          </Button>
          <Link
            href={`/criar/${site.id}/marca`}
            className="touch-target text-sm font-semibold text-leaf-deep underline underline-offset-4"
          >
            Mudar cores ou sensação antes
          </Link>
        </div>
        {redoOpen && waitUntil === null && (
          <div id="refazer-motivo">
            <RedoPanel
              busy={acting === "redo"}
              onSubmit={(feedback) =>
                act("redo", async () => {
                  await requestDirections(site.id, feedback);
                  setRedoOpen(false);
                })
              }
            />
          </div>
        )}
        {quota && (
          <p id="refazer-info" className="text-sm text-ink-soft">
            {waitUntil
              ? `${nextRoundAt(waitUntil)} ${extraRoundRule}`
              : quota.unlimited
                ? "Conta da equipe: peça quantas quiser."
                : redoUsage(quota.used, quota.free)}
          </p>
        )}
      </div>
    </section>
  );
}

function DirectionCard({
  direction,
  brandColors,
  renders,
  busy,
  choosing,
  onChoose,
}: {
  direction: DirectionRow;
  /** The colors the client chose. */
  brandColors: readonly string[];
  renders: Record<string, string>;
  busy: boolean;
  choosing: boolean;
  onChoose: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const desktop = direction.screenshots.find((path) => path.endsWith("-1280.png"));
  const phone = direction.screenshots.find((path) => path.endsWith("-390.png"));
  const label = directionLabels[direction.direction];
  const palette = direction.identity.palette;
  // E57 PR 1: only a direction that holds the chosen colors says "Suas cores" (one drawn before
  // E57 may have moved the hue).
  const chosen =
    palette?.background && holdsBrandColors(brandColors, palette)
      ? yourColors(brandColors, { background: palette.background })
      : [];
  const note = brandNote(direction.brandRule, brandColors, palette ?? {});
  const colors = Object.values(palette ?? {})
    .filter((value) => /^#[0-9a-f]{6}$/i.test(value))
    .slice(0, 5);

  return (
    // A column, so the buttons line up at the bottom whatever each note's length.
    <li className="flex flex-col gap-4 rounded-xl border border-input bg-card p-4">
      <div className="relative">
        <Shot
          url={desktop && renders[desktop]}
          alt={`Direção ${label}, no computador`}
          className="aspect-[1280/800]"
        />
        {phone && (
          <Shot
            url={renders[phone]}
            alt={`Direção ${label}, no celular`}
            className="absolute right-2 -bottom-3 aspect-[390/844] w-[26%] shadow-lg"
          />
        )}
      </div>
      <div className="grid gap-1 pt-2">
        <h3 className="text-[1.125rem] font-semibold">{label}</h3>
        <p className="text-sm text-ink-soft">
          {direction.sentence || directionNotes[direction.direction]}
        </p>
      </div>
      {chosen.length > 0 ? (
        <div className="grid gap-2">
          <p id={`cores-${direction.id}`} className="text-sm font-semibold">
            Suas cores
          </p>
          <ul aria-labelledby={`cores-${direction.id}`} className="grid gap-1.5">
            {chosen.map((color) => (
              <li key={color.hex} className="flex items-start gap-2 text-sm">
                <span
                  aria-hidden="true"
                  className="mt-0.5 size-5 shrink-0 rounded-full border border-border"
                  style={{ backgroundColor: color.hex }}
                />
                <span className="grid">
                  <span className="font-mono text-[0.8125rem]">{color.hex}</span>
                  {color.note && <span className="text-ink-soft">{color.note}</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        colors.length > 0 && (
          <div className="grid gap-1.5">
            <div className="flex gap-1.5" aria-hidden="true">
              {colors.map((color) => (
                <span
                  key={color}
                  className="size-5 rounded-full border border-border"
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
            {note && <p className="text-sm text-ink-soft">{note}</p>}
          </div>
        )
      )}
      {confirming ? (
        <div className="mt-auto grid gap-2">
          <p className="text-sm">Escolher “{label}”? A identidade fica fixa depois disso.</p>
          <div className="flex gap-2">
            <Button aria-busy={choosing || undefined} size="lg" disabled={busy} onClick={onChoose}>
              {choosing ? "Escolhendo…" : "Sim, escolher"}
            </Button>
            <Button size="lg" variant="ghost" disabled={busy} onClick={() => setConfirming(false)}>
              Voltar
            </Button>
          </div>
        </div>
      ) : (
        <Button size="lg" disabled={busy} onClick={() => setConfirming(true)} className="mt-auto">
          Escolher esta
        </Button>
      )}
    </li>
  );
}

export function Shot({
  url,
  alt,
  className,
}: {
  url?: string | false;
  alt: string;
  className?: string;
}) {
  return (
    <div className={cn("overflow-hidden rounded-lg border border-border bg-table", className)}>
      {url ? (
        // biome-ignore lint/performance/noImgElement: a short-lived signed address of a private file
        <img src={url} alt={alt} className="size-full object-cover object-top" />
      ) : (
        <span className="sr-only">{alt}</span>
      )}
    </div>
  );
}

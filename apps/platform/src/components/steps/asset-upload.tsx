"use client";

import type { FormDraft } from "@brotasites/schema/v1.2";
import { Camera, ImagePlus, Lightbulb, LoaderCircle, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm12 } from "@/lib/form-store";
import { type PhotoIssue, photoIssueText } from "@/lib/photo-quality";
import { PhotoError } from "@/lib/photos";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { assetUrls, removeAsset, uploadAsset } from "@/lib/uploads";
import { cn } from "@/lib/utils";
import { Confirm } from "./fields";

// Uploads for the form: the logo (step 2) and the photos (step 4). Files go to the person's
// private folder; the generation job cleans them before any site uses them.

export function useAssetUrls(assetIds: (string | null | undefined)[]) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const key = assetIds.filter(Boolean).sort().join(",");
  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed by the ids
  useEffect(() => {
    const supabase = getBrowserSupabase();
    const missing = key.split(",").filter((id) => id && !urls[id]);
    if (!supabase || missing.length === 0) return;
    assetUrls(supabase, missing).then((found) => setUrls((current) => ({ ...current, ...found })));
  }, [key]);
  return [
    urls,
    (id: string, url: string) => setUrls((current) => ({ ...current, [id]: url })),
  ] as const;
}

let sending = 0;
/** E59: a photo is still on its way, so the step waits instead of leaving it behind. */
export const uploadsPending = () => sending > 0;

/** E64: what could be better in the photos sent on this visit; a hint, so nothing is stored. */
const issues = new Map<string, PhotoIssue>();

/** The hint about a photo just sent, or nothing. */
export function PhotoHint({ assetId }: { assetId: string }) {
  const issue = issues.get(assetId);
  if (!issue) return null;
  return (
    <p className="flex items-start gap-2 text-[0.9375rem]">
      <Lightbulb aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-leaf-deep" />
      {photoIssueText[issue]}
    </p>
  );
}

/** E64: light, color and crop corrected on the site's copy of the photo. */
export function AdjustField({
  checked,
  onChange,
}: {
  checked: boolean | undefined;
  onChange: (adjust: boolean) => void;
}) {
  return (
    <Confirm checked={checked === true} onChange={onChange}>
      Ajustar luz, cor e corte no site.{" "}
      <span className="text-ink-soft">A original fica guardada.</span>
    </Confirm>
  );
}

let held: Set<string> | null = null;
/**
 * E59 PR 5: while a panel of the site page is open, files wait: the person may still cancel.
 * Ends by deleting what `kept`, the answers that stay, do not use.
 */
export function holdAssets(kept: () => FormDraft): () => void {
  const mine = new Set<string>();
  held = mine;
  return () => {
    if (held === mine) held = null;
    const used = JSON.stringify(kept());
    for (const id of mine) if (!used.includes(id)) discardAsset(id);
  };
}

/** Deletes a file the answers no longer use. */
export function discardAsset(assetId: string | null | undefined) {
  if (held && assetId) {
    held.add(assetId);
    return;
  }
  const supabase = getBrowserSupabase();
  if (supabase && assetId) void removeAsset(supabase, assetId).catch(() => {});
}

export function useUploader(kind: "image" | "logo", maxSide?: number) {
  const { siteId, account } = useForm12();
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState<string | null>(null);
  async function upload(files: File[], onDone: (assetId: string, previewUrl: string) => void) {
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    setError(null);
    setBusy(files.length);
    sending += files.length;
    const panel = held;
    for (const file of files) {
      try {
        const uploaded = await uploadAsset(
          supabase,
          { userId: account.userId, siteId },
          file,
          kind,
          maxSide,
        );
        if (kind === "image" && uploaded.issue) issues.set(uploaded.assetId, uploaded.issue);
        panel?.add(uploaded.assetId);
        // The panel closed during the upload: nobody is waiting for this file.
        if (panel && panel !== held) discardAsset(uploaded.assetId);
        else onDone(uploaded.assetId, uploaded.previewUrl);
      } catch (caught) {
        setError(
          caught instanceof PhotoError
            ? caught.message
            : "Não foi possível enviar a foto. Tente de novo.",
        );
      }
      setBusy((n) => n - 1);
      sending--;
    }
  }
  return { busy, error, upload, discard: discardAsset };
}

/** What phones and computers can send; the browser turns it into WebP. */
const ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif";

export function PickFiles({
  label,
  multiple = false,
  disabled,
  camera = false,
  className,
  onFiles,
}: {
  label: string;
  multiple?: boolean;
  disabled?: boolean;
  /** Opens the camera; shown only on touch screens (some phones' pickers have no camera). */
  camera?: boolean;
  className?: string;
  onFiles: (files: File[]) => void;
}) {
  const Icon = camera ? Camera : ImagePlus;
  return (
    <label
      className={cn(
        "inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-line-strong px-4 text-[0.9375rem] font-semibold text-leaf-deep transition-colors duration-150 hover:border-leaf hover:bg-leaf-wash/50 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-leaf",
        disabled && "cursor-not-allowed opacity-50",
        camera && "hidden pointer-coarse:inline-flex",
        className,
      )}
    >
      <input
        type="file"
        accept={ACCEPT}
        capture={camera ? "environment" : undefined}
        multiple={multiple}
        disabled={disabled}
        className="sr-only"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          if (files.length > 0) onFiles(files);
        }}
      />
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      {label}
    </label>
  );
}

export function UploadStatus({ busy, error }: { busy: number; error: string | null }) {
  return (
    <div role="status" className="text-sm empty:hidden">
      {busy > 0 && (
        <span className="inline-flex items-center gap-2 text-ink-soft">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          Enviando {busy > 1 ? `${busy} fotos` : "a foto"}…
        </span>
      )}
      {error && <span className="font-semibold text-destructive">{error}</span>}
    </div>
  );
}

export function Thumb({
  url,
  alt,
  onRemove,
  removeLabel,
  wide = false,
}: {
  url?: string;
  alt: string;
  onRemove: () => void;
  removeLabel: string;
  /** 4:3, as the site frames an item's photo (E59). */
  wide?: boolean;
}) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-lg border border-border bg-table",
        wide ? "aspect-[4/3] w-32" : "size-24",
      )}
    >
      {url ? (
        // biome-ignore lint/performance/noImgElement: a signed address of the person's own file
        <img src={url} alt={alt} className="size-full object-cover" />
      ) : (
        <span className="sr-only">{alt}</span>
      )}
      <button
        type="button"
        onClick={onRemove}
        aria-label={removeLabel}
        className="absolute top-1 right-1 inline-flex size-9 after:absolute after:-inset-1 items-center justify-center rounded-full bg-card/90 text-ink shadow-sm"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}

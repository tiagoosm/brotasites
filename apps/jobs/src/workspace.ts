import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  cleanImage,
  ImageRejected,
  LOGO_LOW_RESOLUTION_WARNING,
  type LogoFacts,
  logoVisionPng,
  type PhotoFrame,
} from "@brotasites/generator";
import { type FormDraft, itemPhotos, PHOTO_LIMITS } from "@brotasites/schema/v1.2";
import type { AnySiteConfig } from "@brotasites/schema/v1.3";
import type { AssetRecord, PipelineStore } from "./store.js";

// A job's scratch folder: the config, the cleaned photos next to it (assets/<id>.webp, where
// the templates look for them) and the builds.

export interface Workspace {
  dir: string;
  /** Asset ids whose photo passed the pipeline. */
  assets: Set<string>;
  /** Some photo is big enough to fill a wide frame (the engine picks variants by this). */
  strongPhoto: boolean;
  /** Dominant colors extracted from the uploaded logo, ordered by prevalence. */
  logoColors: string[];
  /** Deterministic evidence for business photos. */
  photoEvidence: Array<{
    dominantColors: string[];
    light: "dark" | "balanced" | "bright";
    saturation: "muted" | "balanced" | "vivid";
    orientation: "square" | "portrait" | "landscape";
    strong: boolean;
  }>;
  /**
   * E58 PR 3: each photo's size and shape and its measured frame (subject and light under the
   * text), by asset id, for the immersive hero.
   */
  photoFacts: Map<
    string,
    { strong: boolean; orientation: "square" | "portrait" | "landscape"; frame?: PhotoFrame }
  >;
  /** Evidence about the logo background. */
  logoEvidence: { dominantColors: string[]; backgroundRemoved: boolean } | null;
  /** E57 PR 2: the logo's measured facts (kept apart: the art director's input stays as it was). */
  logoFacts?: LogoFacts;
  /** E57 PR 2: the cleaned logo as a small PNG for the logo_style vision task. */
  logoPng?: { data: string; hash: string };
  /** pt-BR notes about refused or weak photos. */
  warnings: string[];
  writeConfig(config: AnySiteConfig | object): Promise<string>;
  dispose(): Promise<void>;
}

/** Downloads every photo the client sent and keeps only the cleaned copies (docs/security.md). */
export async function prepareWorkspace(
  store: PipelineStore,
  siteId: string,
  content?: FormDraft["content"],
): Promise<Workspace> {
  const dir = await mkdtemp(join(tmpdir(), `brotasites-job-${siteId.slice(0, 8)}-`));
  await mkdir(join(dir, "assets"));
  const assets = new Set<string>();
  // E59: only the general photos of the answers count for the look. One product or person says
  // nothing about the business's photos, nor does a file the answers no longer use.
  const ofBusiness = content && new Set((content.photos ?? []).map((photo) => photo?.assetId));
  const beyond = new Set(
    itemPhotos(content)
      .slice(PHOTO_LIMITS.items)
      .map((photo) => photo.assetId),
  );
  // E64: the photos to correct. A before and after is compared, so neither side is ever touched.
  const adjust = new Set(
    [
      ...(content?.photos ?? []).filter(
        (photo) => photo?.use !== "antes" && photo?.use !== "depois",
      ),
      ...itemPhotos(content),
    ]
      .filter((photo) => photo?.adjust)
      .map((photo) => photo.assetId),
  );
  const focus: Record<string, { x: number; y: number }> = {};
  const warnings: string[] = [];
  let strongPhoto = false;
  let logoColors: string[] = [];
  const photoEvidence: Workspace["photoEvidence"] = [];
  const photoFacts: Workspace["photoFacts"] = new Map();
  let logoEvidence: Workspace["logoEvidence"] = null;
  let logoPng: Workspace["logoPng"];
  let logoFacts: Workspace["logoFacts"];
  for (const asset of await store.listAssets(siteId)) {
    if (beyond.has(asset.id)) continue;
    try {
      const clean = await cleanImage(await store.downloadAsset(asset), {
        kind: asset.kind,
        adjust: adjust.has(asset.id),
      });
      if (adjust.has(asset.id) && clean.frame) focus[asset.id] = clean.frame.focus;
      await writeFile(join(dir, "assets", `${asset.id}.webp`), clean.data);
      assets.add(asset.id);
      const general = asset.kind === "image" && (!ofBusiness || ofBusiness.has(asset.id));
      if (general && clean.strong) strongPhoto = true;
      if (asset.kind === "logo" && clean.dominantColors.length > 0) {
        logoColors = clean.dominantColors;
        logoEvidence = {
          dominantColors: clean.dominantColors,
          backgroundRemoved: clean.logoBackgroundRemoved,
        };
      }
      if (asset.kind === "logo" && clean.logo) {
        logoFacts = clean.logo;
        logoPng = await logoVisionPng(clean.data);
        if (clean.logo.lowResolution) warnings.push(LOGO_LOW_RESOLUTION_WARNING);
      }
      if (general) {
        photoEvidence.push(clean.evidence);
        photoFacts.set(asset.id, {
          strong: clean.strong,
          orientation: clean.evidence.orientation,
          ...(clean.frame ? { frame: clean.frame } : {}),
        });
      }
    } catch (error) {
      warnings.push(photoWarning(asset, error));
    }
  }
  // Where the subject of each corrected photo is: the templates crop around it.
  await writeFile(join(dir, "assets", "photo-focus.json"), JSON.stringify(focus));
  return {
    dir,
    assets,
    strongPhoto,
    logoColors,
    photoEvidence,
    photoFacts,
    logoEvidence,
    ...(logoPng ? { logoPng } : {}),
    ...(logoFacts ? { logoFacts } : {}),
    warnings,
    async writeConfig(config) {
      const path = join(dir, "site-config.json");
      await writeFile(path, JSON.stringify(config, null, 2));
      return path;
    },
    dispose: () => rm(dir, { recursive: true, force: true }),
  };
}

function photoWarning(asset: AssetRecord, error: unknown): string {
  const what = asset.kind === "logo" ? "O logo" : "Uma foto";
  if (error instanceof ImageRejected) return `${what} não pôde ser usada: ${error.message}`;
  return `${what} não pôde ser lida e ficou de fora.`;
}

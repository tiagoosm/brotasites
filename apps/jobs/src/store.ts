import type { AiCache, AssetBank, UsageStore } from "@brotasites/ai";
import type {
  CatalogWeights,
  DesignFeatures,
  DirectionId,
  UniquenessRegistry,
} from "@brotasites/engine";
import type { AnySiteConfig, FormDraft, Identity, SiteDrawing } from "@brotasites/schema/v1.3";
import type { LearnedRow, LearningRows } from "./catalog-learning.js";

// What the jobs need from the database, behind an interface so the pipeline runs the same on
// Supabase (supabase-store.ts) and in memory (tests). Statuses follow docs/product.md.

export type SiteStatus =
  | "draft"
  | "generating_directions"
  | "awaiting_direction_choice"
  | "building"
  | "awaiting_approval"
  | "publishing"
  | "live"
  | "needs_attention"
  | "suspended"
  | "grace";

export type JobKind = "directions" | "build" | "publish";

export interface Job {
  id: string;
  siteId: string;
  kind: JobKind;
  /** How many times the job was started, this run included. */
  attempts: number;
  payload: Record<string, unknown>;
}

export interface SiteRecord {
  id: string;
  ownerId: string;
  status: SiteStatus;
  round: number;
  subdomain: string | null;
  approvedDirection: string | null;
  previewToken: string | null;
  draft: FormDraft;
  /** The config the site was last built with. */
  config: AnySiteConfig | null;
}

export interface DirectionRecord {
  id: string;
  siteId: string;
  round: number;
  direction: DirectionId;
  identity: Identity;
  features: DesignFeatures;
  source: "ai" | "engine";
  screenshots: string[];
  /** The composition's key, for the admin's metrics per composition. */
  compositionKey?: string;
  /** E64: the sample the AI drew; kept inside `features` in the database. */
  drawing?: SiteDrawing;
}

export interface AssetRecord {
  id: string;
  bucket: string;
  storagePath: string;
  kind: "logo" | "image";
}

/** The timeline entries a finished build leaves: ready, or held for the team. */
export const buildEnds = ["site_built", "review_needs_attention"];

export interface SitePatch {
  status?: SiteStatus;
  statusMessage?: string | null;
  previewToken?: string;
  config?: AnySiteConfig;
  publishedAt?: Date;
  /** E59 PR 5: the answers this version was built from (`clearBuiltEdits` on the draft). */
  editsBuilt?: FormDraft;
  /** E64: a drawing made anew; sentences typed for the one before it leave the draft. */
  freshDrawing?: boolean;
}

/** What a deleted site left in hosting (site_purges, E15). */
export interface SitePurge {
  id: number;
  siteId: string;
  subdomain: string | null;
  attempts: number;
}

export interface PipelineStore {
  /** Takes the oldest queued job of these kinds (or the given one) and marks it running. */
  claimJob(kinds: JobKind[], jobId?: string): Promise<Job | null>;
  finishJob(jobId: string, status: "done" | "failed", error?: string): Promise<void>;
  /** Puts a failed job back in the queue for its next attempt. */
  requeueJob(jobId: string, error: string): Promise<void>;
  /**
   * Puts a job back in the queue only if it is still "running": its process died (E37, out of
   * memory) and nothing marked it. A finished or queued job is left alone.
   */
  requeueIfRunning(jobId: string, error: string): Promise<void>;
  /**
   * E39: the Trigger.dev run working on a job (payload.triggerRunId), so the admin can open it
   * in Runs. Never fails the job: a lost id only costs the link.
   */
  recordRun(jobId: string, runId: string): Promise<void>;

  loadSite(siteId: string): Promise<SiteRecord>;
  updateSite(siteId: string, patch: SitePatch): Promise<void>;
  /** A timeline entry the client sees (pt-BR). */
  addEvent(siteId: string, kind: string, message: string): Promise<void>;

  saveDirections(
    siteId: string,
    round: number,
    directions: Omit<DirectionRecord, "id" | "siteId" | "round">[],
  ): Promise<DirectionRecord[]>;
  getDirection(directionId: string): Promise<DirectionRecord | null>;
  /** E41: every direction of a site, all rounds (a redo keeps away from the earlier ones). */
  listDirections(siteId: string): Promise<DirectionRecord[]>;
  /**
   * E51: the client's own domain when it is active and the site's main address (site_domains),
   * or null. The live site is built for it (canonical, Open Graph, structured data).
   */
  primaryDomain(siteId: string): Promise<string | null>;

  listAssets(siteId: string): Promise<AssetRecord[]>;
  downloadAsset(asset: AssetRecord): Promise<Uint8Array>;
  /** Writes a render (direction screenshot) to the private renders bucket. */
  uploadRender(path: string, data: Uint8Array, contentType: string): Promise<void>;

  /** E59 PR 5: true when the last finished build ended in an incident for the team. */
  lastBuildHeld(siteId: string): Promise<boolean>;
  saveReport(siteId: string, status: string, report: unknown): Promise<void>;
  /** True when the site has a confirmed payment to publish, or the team's courtesy (E67). */
  hasPaidPublish(siteId: string): Promise<boolean>;
  /** The admin's recommended and retired compositions and variants (E11). */
  catalogWeights(): Promise<CatalogWeights>;
  /** E56 PR 7: every direction and site, for the daily catalog learning. */
  learningRows(): Promise<LearningRows>;
  /** E56 PR 7: replaces the learned weights (catalog_learned_weights). */
  saveLearnedWeights(rows: LearnedRow[]): Promise<void>;

  /** Takes the oldest pending hosting cleanup of a deleted site (at most 5 attempts). */
  claimPurge(): Promise<SitePurge | null>;
  finishPurge(id: number, error?: string): Promise<void>;

  registry: UniquenessRegistry & { markApproved(siteId: string): Promise<void> };
  usage: UsageStore;
  cache: AiCache;
  /** E56 PR 6b: the bank of generated ornament pieces. */
  pieceBank: AssetBank;
}

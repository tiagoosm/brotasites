import { join } from "node:path";
import { homeOf, innerOf } from "@brotasites/freeform";
import { checkGates, type Finding } from "@brotasites/reviewer";
import {
  type FormDraft,
  isEmptyFeedback,
  type RedoFeedback,
  type SiteConfig13,
  type SiteDrawing,
  withClientEdits,
  withoutDrawingEdits,
} from "@brotasites/schema/v1.3";
import type { Browser } from "@playwright/test";
import type { PipelineDeps } from "../pipeline.js";
import type { DirectionRecord, SiteRecord } from "../store.js";
import type { Workspace } from "../workspace.js";
import {
  colored,
  type DrawingRoom,
  drawHome,
  drawInner,
  drawSamples,
  type HomeResult,
  keepHome,
  renamed,
  rewriteTexts,
  type Sample,
} from "./drawn.js";
import type { Redo } from "./prompts.js";
import { assemble, innerIds, prepareSubject, withConfig } from "./site.js";
import { isModelDown, Studio } from "./studio.js";

// A drawn site inside the pipeline (E64): what each job asks of the drawings, and what the client
// and the team hear about it. The drawing itself is drawn.ts; the files, site.ts.

/** The day's budget is used up and this site did not pay yet: its job waits for the next day. */
export class CeilingWait extends Error {
  constructor(readonly opensAt: Date | null) {
    super("The account's AI ceiling is reached.");
  }
}

/**
 * Seconds until the next day in São Paulo, spread over its first half hour. A site waiting for its
 * account's ceiling asks once a day: a payment may open it before the date it was told.
 */
export function ceilingWaitSeconds(now = new Date(), spread = Math.random()): number {
  // UTC-3 all year: the day turns at 03:00 UTC.
  const local = new Date(now.getTime() - 3 * 3_600_000);
  const next = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 1, 3, 5);
  return Math.ceil((next - now.getTime()) / 1000 + spread * 1800);
}

/** Runs `work` with one Chromium and one bill for the whole job. */
async function inRoom<T>(
  deps: PipelineDeps,
  site: SiteRecord,
  workspace: Workspace,
  work: (room: DrawingRoom) => Promise<T>,
): Promise<T> {
  const drawing = deps.drawing;
  if (!drawing) throw new Error("This site was drawn by the AI, and the drawings are not set up.");
  const browser: Browser = await drawing.browser();
  try {
    return await work({
      studio: new Studio(
        drawing,
        { siteId: site.id, accountId: site.ownerId },
        (usd, call) => deps.ai.recordCall(usd, call),
        deps.store.cache,
      ),
      browser,
      root: workspace.dir,
      log: (message) => deps.log?.(message),
    });
  } finally {
    await browser.close();
  }
}

async function waitForCeiling(deps: PipelineDeps, site: SiteRecord): Promise<void> {
  const { open, opensAt } = await deps.ai.balance({ siteId: site.id, accountId: site.ownerId });
  if (!open) throw new CeilingWait(opensAt);
}

const redoOf = (feedback: RedoFeedback | undefined, before: readonly DirectionRecord[]): Redo => ({
  notes:
    feedback && !isEmptyFeedback(feedback)
      ? [...feedback.reasons.map((reason) => `wants: ${reason}`), feedback.note ?? ""].filter(
          Boolean,
        )
      : [],
  previous: before.flatMap((item) => (item.drawing ? [item.drawing.sentence] : [])),
});

/**
 * The samples of a round, by direction. Empty when none of them holds, or when the model does not
 * answer and there is no other attempt: then the round is the catalog's.
 */
export async function samplesFor(
  deps: PipelineDeps,
  site: SiteRecord,
  workspace: Workspace,
  config: SiteConfig13,
  options: { feedback?: RedoFeedback; before: readonly DirectionRecord[]; last: boolean },
): Promise<Partial<Record<string, Sample>>> {
  await waitForCeiling(deps, site);
  try {
    return await inRoom(deps, site, workspace, async (room) => {
      const subject = await prepareSubject(workspace, config);
      const samples = await drawSamples(room, subject, redoOf(options.feedback, options.before));
      await deps.store.saveReport(site.id, "samples", {
        engine: "drawn",
        kept: Object.keys(samples),
        costUsd: room.studio.costUsd,
        stages: room.studio.stages,
      });
      return samples;
    });
  } catch (error) {
    if (!options.last || !isModelDown(error)) throw error;
    deps.log?.("drawing: the model did not answer, the round is the catalog's");
    return {};
  }
}

/** The drawing a build starts from: the site's own, or the chosen sample. */
export function drawingFor(
  site: SiteRecord,
  direction: DirectionRecord,
): { kept?: SiteDrawing; sample: SiteDrawing } | null {
  if (!direction.drawing) return null;
  const before = site.config?.schemaVersion === "1.3" ? site.config : null;
  const same =
    before?.design.approvedDirectionId === direction.direction &&
    before.design.round === direction.round;
  // Our side gave up on this sample before: the site the client has seen since is the catalog's.
  if (same && before?.drawingDropped) return null;
  return {
    sample: direction.drawing,
    ...(same && before?.drawing ? { kept: before.drawing } : {}),
  };
}

/** The config with a drawing in it, and the client's own sentences over it. */
const withDrawing = (config: SiteConfig13, drawing: SiteDrawing, draft: FormDraft): SiteConfig13 =>
  withClientEdits({ ...config, drawing }, draft);

const sentencesOf = (drawing: SiteDrawing | undefined) =>
  drawing &&
  JSON.stringify([
    drawing.texts,
    Object.entries(drawing.pages).map(([id, page]) => [id, page?.texts]),
  ]);

export interface DrawnBuild {
  /** null: the drawing could not be kept, and the catalog builds the site. */
  config: SiteConfig13 | null;
  /** What only the client can change. */
  clientFix: string[];
  findings: Finding[];
  report: Record<string, unknown>;
}

export interface DrawnBuildInput {
  site: SiteRecord;
  direction: DirectionRecord;
  workspace: Workspace;
  /** The site with its texts, and the same with the client's answers alone. */
  config: SiteConfig13;
  form: SiteConfig13;
  start: { kept?: SiteDrawing; sample: SiteDrawing };
  /** The client told more, or the team asked: our sentences are written again. */
  rewrite: boolean;
  notes: string[];
  /** The rest of the text did not change since the last build. */
  sameText: boolean;
  last: boolean;
  /** The compliance task, already with its cost logged. */
  compliance?: (config: SiteConfig13, form: SiteConfig13) => Promise<Finding[]>;
  rewriteCopy: (config: SiteConfig13, notes: string[]) => Promise<SiteConfig13>;
}

const clientFixes = (findings: readonly Finding[]) => [
  ...new Set(findings.flatMap((item) => (item.clientFix ? [item.clientFix] : []))),
];

export async function buildDrawn(deps: PipelineDeps, input: DrawnBuildInput): Promise<DrawnBuild> {
  const { site, workspace, start } = input;
  const draft = start.kept ? site.draft : withoutDrawingEdits(site.draft);
  const paid = await deps.store.hasPaidPublish(site.id);
  if (!start.kept && !paid) await waitForCeiling(deps, site);
  const before = site.config as SiteConfig13 | null;

  return inRoom(deps, site, workspace, async (room) => {
    // Our copy keeps the rules before it reaches the page; past one new try, the client's own words.
    let copy = input.config;
    const broken = () =>
      checkGates(copy, input.form).filter((item) => item.severity === "high" && !item.clientFix);
    if (broken().length > 0) {
      copy = await input.rewriteCopy(
        copy,
        broken().map((item) => item.message),
      );
      if (broken().length > 0) copy = input.form;
    }
    const base = await prepareSubject(workspace, copy);
    const seen = (config: SiteConfig13, drawing: SiteDrawing) => ({
      ...withConfig(base, { ...config, drawing }),
      form: withDrawing(input.form, drawing, draft),
    });
    const mine = (config: SiteConfig13) => new Set(config.ai.userEditedFields);

    /** The page with the client's data as it is; the approved colors stay in what is stored. */
    const keep = async (config: SiteConfig13): Promise<HomeResult | null> => {
      const drawing = config.drawing as SiteDrawing;
      const overridden = Object.keys(config.design.overrides.colors ?? {}).length > 0;
      const now = colored(drawing, config);
      const result = await keepHome(room, seen(config, now), now, { soft: overridden });
      if (!result) return null;
      return {
        ...result,
        drawing: overridden ? { ...result.drawing, tokens: drawing.tokens } : result.drawing,
      };
    };

    let config: SiteConfig13;
    let result: HomeResult | null;
    if (start.kept) {
      config = withDrawing(copy, start.kept, draft);
      let drawing = before
        ? renamed(config.drawing as SiteDrawing, before, copy, mine(config))
        : (config.drawing as SiteDrawing);
      if (input.rewrite) {
        drawing = await rewriteTexts(
          room,
          seen(config, drawing),
          drawing,
          input.notes,
          mine(config),
        );
      }
      config = { ...config, drawing };
      result = await keep(config);
      if (!result && config.design.overrides.colors) {
        const { colors: _colors, ...overrides } = config.design.overrides;
        config = { ...config, design: { ...config.design, overrides } };
        copy = { ...copy, design: config.design };
        result = await keep(config);
        if (result) {
          await deps.store.addEvent(
            site.id,
            "colors_kept",
            "As cores novas deixariam partes do site difíceis de ler. Mantivemos as cores de antes.",
          );
        }
      }
    } else {
      config = { ...copy, drawing: input.start.sample };
      const now = colored(input.start.sample, config);
      result = await drawHome(room, seen(config, now), input.direction.direction, now, {
        mayWait: !input.last,
      });
      if (result && now !== input.start.sample) {
        result.drawing = { ...result.drawing, tokens: input.start.sample.tokens };
      }
    }
    const report = () => ({
      engine: "drawn",
      costUsd: room.studio.costUsd,
      stages: room.studio.stages,
      fixRounds: result?.rounds ?? 0,
      problems: result?.problems ?? [],
    });
    if (!result) return { config: null, clientFix: [], findings: [], report: report() };

    const check = async () => {
      const form = withDrawing(input.form, result?.drawing as SiteDrawing, draft);
      const gates = checkGates(config, form);
      if (clientFixes(gates).length > 0) return gates;
      const unread =
        !input.sameText || sentencesOf(config.drawing) !== sentencesOf(before?.drawing);
      return [
        ...gates,
        ...(unread && input.compliance ? await input.compliance(config, form) : []),
      ];
    };
    config = { ...config, drawing: result.drawing };
    let findings = await check();
    const refused = findings.filter(
      (item) => item.severity === "high" && !item.clientFix && item.check.startsWith("compliance:"),
    );
    if (refused.length > 0 && clientFixes(findings).length === 0) {
      const notes = refused.map((item) => item.message);
      const written = await input.rewriteCopy(copy, notes);
      const drawing = await rewriteTexts(
        room,
        seen(config, result.drawing),
        result.drawing,
        notes,
        mine(config),
      );
      config = { ...written, design: config.design, drawing, ai: { ...written.ai } };
      config.ai.userEditedFields = [...new Set([...written.ai.userEditedFields, ...mine(config)])];
      config = withDrawing(config, drawing, draft);
      result = (await keep(config)) ?? result;
      config = { ...config, drawing: result.drawing };
      findings = await check();
    }
    // Written twice by us and still refused: the words are the client's own (cascade.ts).
    const clientFix = [
      ...clientFixes(findings),
      ...findings
        .filter(
          (item) =>
            item.severity === "high" && !item.clientFix && item.check.startsWith("compliance:"),
        )
        .map((item) => item.message),
    ];
    if (paid && clientFix.length === 0) {
      config = { ...config, drawing: await innerPages(room, seen, config, !input.last) };
    }
    return { config, clientFix, findings, report: report() };
  });
}

async function innerPages(
  room: DrawingRoom,
  seen: (config: SiteConfig13, drawing: SiteDrawing) => Awaited<ReturnType<typeof prepareSubject>>,
  config: SiteConfig13,
  mayWait: boolean,
): Promise<SiteDrawing> {
  const drawing = config.drawing as SiteDrawing;
  const now = colored(drawing, config);
  const drawn = await drawInner(room, seen(config, now), now, { mayWait });
  return { ...drawn, tokens: drawing.tokens };
}

/**
 * The files of a drawn site, over the catalog's build of the same config (site.ts). `under` is
 * that build's folder, made at "/".
 */
export async function writeDrawn(
  deps: PipelineDeps,
  site: SiteRecord,
  workspace: Workspace,
  config: SiteConfig13,
  options: { under: string; outName: string; base: string; preview: boolean },
): Promise<string> {
  const outDir = join(workspace.dir, options.outName);
  const drawing = colored(config.drawing as SiteDrawing, config);
  await inRoom(deps, site, workspace, async (room) =>
    assemble({
      subject: await prepareSubject(workspace, config),
      pages: {
        home: homeOf(drawing),
        inner: Object.fromEntries(
          innerIds(config).map((id) => [id, innerOf(drawing, id as never)] as const),
        ),
      },
      under: options.under,
      outDir,
      base: options.base,
      preview: options.preview,
      browser: room.browser,
    }),
  );
  return outDir;
}

/** The inner pages before a paid site goes up: drawn once, measured each time. */
export async function finishDrawn(
  deps: PipelineDeps,
  site: SiteRecord,
  workspace: Workspace,
  config: SiteConfig13,
  last: boolean,
): Promise<SiteConfig13> {
  if (innerIds(config).length === 0) return config;
  return inRoom(deps, site, workspace, async (room) => {
    const base = await prepareSubject(workspace, config);
    const drawing = await innerPages(
      room,
      (now, item) => withConfig(base, { ...now, drawing: item }),
      config,
      !last,
    );
    await deps.store.saveReport(site.id, "inner-pages", {
      engine: "drawn",
      reserve: drawing.reserve ?? [],
      costUsd: room.studio.costUsd,
      stages: room.studio.stages,
    });
    return { ...config, drawing };
  });
}

/** Tells the team, once, about inner pages that went up made of our own blocks. */
export async function reportReserve(
  deps: PipelineDeps,
  site: SiteRecord,
  before: SiteDrawing | undefined,
  after: SiteDrawing | undefined,
): Promise<void> {
  const known = new Set(before?.reserve ?? []);
  const fresh = (after?.reserve ?? []).filter((id) => !known.has(id));
  if (fresh.length === 0) return;
  await deps.store.addEvent(
    site.id,
    "page_reserve",
    `Algumas páginas ficaram numa versão mais simples, com todo o conteúdo: ${fresh.join(", ")}.`,
  );
}

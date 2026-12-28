import { cp, mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import {
  type Answer,
  BLOCK_FOOTER,
  blocksFor,
  brandProblems,
  type DirectionId,
  type DrawnPage,
  firstSection,
  homeOf,
  innerOf,
  isOrdered,
  missingBlocks,
  type Part,
  readDrawing,
  storeHome,
  storeInner,
  withFix,
  withoutSections,
  withoutTexts,
  withPalette,
} from "@brotasites/freeform";
import { checkGatesHtml } from "@brotasites/reviewer";
import type { PageId, SiteConfig13, SiteDrawing } from "@brotasites/schema/v1.3";
import type { Browser } from "@playwright/test";
import type { Subject } from "./businesses.js";
import { checkDrawing, firstScreenChange, renderDrawn, textProblems } from "./checks.js";
import {
  finishPrompt,
  innerPrompt,
  problemText,
  type Redo,
  redoPrompt,
  samplesPrompt,
  textsPrompt,
} from "./prompts.js";
import { innerIds } from "./site.js";
import { isModelDown, type Studio } from "./studio.js";

// How a drawn site is made and kept right (E64, docs/freeform.md): samples, home page, inner
// pages, and the same checks again after every change of the client's. A page is fixed at most
// three times; then what still fails is replaced by our own blocks, with the same content. So a
// page only gives up when its first screen itself does not hold.

export const MAX_FIX_ROUNDS = 3;
/** More than this share of the first screen different, and the client would notice. */
const FIRST_SCREEN_TOLERANCE = 0.005;
export const DIRECTION_IDS = [
  "fiel-a-marca",
  "evolucao",
  "contraste",
] as const satisfies readonly DirectionId[];

export interface DrawingRoom {
  studio: Studio;
  browser: Browser;
  /** The job's scratch folder. */
  root: string;
  log: (message: string) => void;
}

type SiteSubject = Subject & { imagesDir: string };
type Check = (page: DrawnPage) => Promise<string[]>;

const line = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)).split("\n")[0] ?? "";

/**
 * What the visitor would meet. The filter has already removed what it reports, and difficult data
 * is not this client's: both are worth a fix, neither holds a page.
 */
const HARMLESS =
  /^(With |html:|css:|literal-color:|loose-text:|slot:|answer:|size:|missing-content:|texts\.)/;
const serious = (problems: readonly string[]) => problems.filter((text) => !HARMLESS.test(text));

async function folder(room: DrawingRoom, subject: SiteSubject, name: string): Promise<string> {
  const dir = join(room.root, "drawn", name, "site");
  await rm(join(dir, ".."), { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  await cp(subject.imagesDir, join(dir, "images"), { recursive: true });
  return dir;
}

/** Measures a page and has it fixed, at most MAX_FIX_ROUNDS times. The best version comes back. */
async function settle(
  room: DrawingRoom,
  subject: SiteSubject,
  first: DrawnPage,
  check: Check,
  options: { name: string; page?: string; rounds?: number },
): Promise<{ page: DrawnPage; problems: string[]; rounds: number }> {
  const fixer = room.studio.fixer(subject, options.page);
  let best = { page: first, problems: await check(first), rounds: 0 };
  let last = best;
  const score = (item: typeof best) => serious(item.problems).length * 100 + item.problems.length;
  try {
    for (let round = 1; round <= (options.rounds ?? MAX_FIX_ROUNDS); round++) {
      if (last.problems.length === 0) break;
      const parts: Partial<Record<Part, string>> | undefined = await fixer.fix(
        last.page,
        last.problems,
      );
      const page = withFix(last.page, parts);
      last = { page, problems: await check(page), rounds: round };
      if (score(last) <= score(best)) best = last;
    }
  } catch (error) {
    // What was drawn is worth keeping even when the model stops answering.
    if (!isModelDown(error)) throw error;
    room.log(`drawing ${options.name}: fixes stopped, ${line(error)}`);
  } finally {
    await fixer.close();
  }
  room.log(
    `drawing ${options.name}: ${last.rounds} fix rounds, ${best.problems.length} problems left`,
  );
  return { ...best, rounds: last.rounds };
}

export interface Sample {
  page: DrawnPage;
  /** The sample as a static site, for the card's pictures. */
  dir: string;
}

/** The three samples. One that does not hold is left out: the catalog's direction stands in. */
export async function drawSamples(
  room: DrawingRoom,
  subject: SiteSubject,
  redo: Redo,
): Promise<Partial<Record<DirectionId, Sample>>> {
  const colors = subject.config.brand.brandColors;
  const answer: Answer = await room.studio.ask(
    "samples",
    `${samplesPrompt(subject)}${redoPrompt(redo)}`,
    subject.images,
  );
  const samples: Partial<Record<DirectionId, Sample>> = {};
  await Promise.all(
    DIRECTION_IDS.map(async (id) => {
      const { page, problems } = readDrawing(answer.get(id), id, colors);
      if (!page) {
        room.log(
          `drawing ${id}: not usable, ${problems.map(problemText).join("; ").slice(0, 200)}`,
        );
        return;
      }
      const dir = await folder(room, subject, id);
      const check: Check = async (current) => [
        ...brandProblems(id, colors, current.tokens).map(problemText),
        ...gateProblems(subject, current),
        ...(await checkDrawing(subject, current, { dir, browser: room.browser, whole: false })),
      ];
      const settled = await settle(room, subject, page, check, { name: id });
      let final = settled.page;
      const untrue = textKeys(subject, final);
      if (untrue.size > 0) final = withoutTexts(final, untrue);
      const left = serious(untrue.size > 0 ? await check(final) : settled.problems);
      if (left.length > 0) {
        room.log(`drawing ${id}: left out, ${left[0]?.slice(0, 200)}`);
        return;
      }
      // The folder has to hold the version kept, not the last one tried.
      await check(final);
      samples[id] = { page: final, dir };
    }),
  );
  return samples;
}

/** Sentences that say what the client's data does not. */
function textKeys(subject: Subject, page: DrawnPage, id?: string): Set<string> {
  return new Set(
    textProblems(subject, page, id).flatMap(
      (text) => /^texts\.([a-z0-9-]+):/.exec(text)?.[1] ?? [],
    ),
  );
}

/** The rules of the trade (promises, blocked topics, the registration) on the page as it reads. */
function gateProblems(subject: Subject, page: DrawnPage, whole = false, id?: string): string[] {
  const { page: rendered } = renderDrawn(subject, page, id ? { page: id } : {});
  return (
    checkGatesHtml(rendered.html, subject.config, subject.form ?? subject.config)
      // The client's own words are theirs to change (pipeline.ts), not the model's.
      .filter((item) => !item.clientFix && (whole || item.check !== "registration-footer"))
      .map((item) => `rule: ${item.message}`)
  );
}

/** Our own blocks at the end of the main part, for whatever the page does not show. */
function completed(subject: Subject, page: DrawnPage): DrawnPage {
  const { page: rendered, content } = renderDrawn(subject, page);
  const blocks = blocksFor(missingBlocks(rendered, content, subject.links), isOrdered);
  return blocks ? { ...page, main: `${page.main}\n${blocks}` } : page;
}

/**
 * The home page once the fixes are over: whatever still fails gives its place to our own blocks,
 * a section first, then all but the first screen. Null when the first screen itself fails.
 */
async function rescueHome(
  room: DrawingRoom,
  subject: SiteSubject,
  page: DrawnPage,
  problems: readonly string[],
  check: Check,
): Promise<DrawnPage | null> {
  const sound = withoutTexts(page, textKeys(subject, page));
  const failing = new Set(
    serious(problems).flatMap((text) => /, in #([\w-]+):/.exec(text)?.[1] ?? []),
  );
  const steps: (() => DrawnPage)[] = [
    () => sound,
    () => ({ ...sound, main: withoutSections(sound.main, failing) }),
    () => ({ ...sound, main: firstSection(sound.main), footer: BLOCK_FOOTER }),
  ];
  for (const [at, step] of steps.entries()) {
    const candidate = completed(subject, step());
    const left = serious(await check(candidate));
    if (left.length === 0) {
      if (at > 0) room.log(`drawing home: our own blocks took the place of what failed (${at})`);
      return candidate;
    }
    room.log(`drawing home: ${left.length} problems left, ${left[0]?.slice(0, 200)}`);
  }
  return null;
}

export interface HomeResult {
  drawing: SiteDrawing;
  problems: string[];
  rounds: number;
}

/** The rest of the home page, after the sample the client chose. */
export async function drawHome(
  room: DrawingRoom,
  subject: SiteSubject,
  direction: string,
  chosen: SiteDrawing,
  options: { mayWait: boolean },
): Promise<HomeResult | null> {
  const sample = homeOf(chosen);
  let answer: Answer = new Map();
  try {
    answer = await room.studio.ask(
      "home",
      finishPrompt(subject, direction, sample),
      subject.images,
    );
  } catch (error) {
    if (options.mayWait || !isModelDown(error)) throw error;
    // No answer after every attempt: the sample, and our own blocks for the rest.
    room.log(`drawing home: our own blocks, ${line(error)}`);
  }
  const more = answer.get("home");
  const start: DrawnPage = {
    ...sample,
    // The sample's own sentences win: the client chose the page with them.
    texts: { ...withFix(sample, { texts: more?.texts ?? "{}" }).texts, ...sample.texts },
    css: `${sample.css}\n${more?.css ?? ""}`,
    main: `${sample.main}\n${more?.main ?? ""}`,
    footer: more?.footer || BLOCK_FOOTER,
  };
  const before = await folder(room, subject, "chosen");
  await checkDrawing(subject, sample, { dir: before, browser: room.browser, whole: false });
  const dir = await folder(room, subject, "home");
  const check: Check = async (page) => {
    const found = [
      ...gateProblems(subject, page, true),
      ...(await checkDrawing(subject, page, { dir, browser: room.browser, whole: true })),
    ];
    const change = await firstScreenChange(room.browser, before, dir);
    if (change > FIRST_SCREEN_TOLERANCE) {
      found.push(
        `first-screen: ${(change * 100).toFixed(1)}% of the first screen is not as in the sample the client chose; the CSS of the new sections must not reach it`,
      );
    }
    return found;
  };
  const settled = await settle(room, subject, more ? start : completed(subject, start), check, {
    name: "home",
  });
  const page =
    settled.problems.length === 0
      ? settled.page
      : ((await rescueHome(room, subject, settled.page, settled.problems, check)) ??
        // The new CSS reached the first screen: the sample alone, with our blocks after it.
        (await rescueHome(room, subject, sample, [], check)));
  if (!page) return null;
  return { drawing: storeHome(page), problems: settled.problems, rounds: settled.rounds };
}

/**
 * The home page with the client's data as it is now. No model is called when it still holds,
 * which is almost always. `soft`: null instead of our own blocks, when there is something better
 * to try first (the approved colors).
 */
export async function keepHome(
  room: DrawingRoom,
  subject: SiteSubject,
  drawing: SiteDrawing,
  options: { soft?: boolean } = {},
): Promise<HomeResult | null> {
  const dir = await folder(room, subject, "home");
  const check: Check = async (page) => [
    ...gateProblems(subject, page, true),
    ...(await checkDrawing(subject, page, {
      dir,
      browser: room.browser,
      whole: true,
      quick: true,
    })),
  ];
  // What was added since goes in first: a fix is asked only for what is really wrong.
  const start = completed(subject, homeOf(drawing));
  const settled = await settle(room, subject, start, check, { name: "home, kept" });
  const page =
    settled.problems.length === 0
      ? settled.page
      : options.soft
        ? serious(settled.problems).length === 0
          ? settled.page
          : null
        : await rescueHome(room, subject, settled.page, settled.problems, check);
  if (!page) return null;
  return {
    drawing: {
      ...storeHome(page),
      pages: drawing.pages,
      ...(drawing.reserve ? { reserve: drawing.reserve } : {}),
    },
    problems: settled.problems,
    rounds: settled.rounds,
  };
}

/** Two at a time: Chromium shares the machine. */
async function inPairs<T>(items: readonly T[], work: (item: T) => Promise<void>): Promise<void> {
  const queue = [...items];
  await Promise.all(
    [0, 1].map(async () => {
      for (let item = queue.shift(); item !== undefined; item = queue.shift()) await work(item);
    }),
  );
}

/**
 * The inner pages of a paid site: the ones never drawn are drawn, the others are measured again
 * with the data as it is now. One that fails is made of our own blocks and listed in `reserve`;
 * with `mayWait`, a model that does not answer stops the job, to run again later.
 */
export async function drawInner(
  room: DrawingRoom,
  subject: SiteSubject,
  drawing: SiteDrawing,
  options: { mayWait: boolean },
): Promise<SiteDrawing> {
  const home = homeOf(drawing);
  const done = new Map<PageId, DrawnPage | null>();
  await inPairs(innerIds(subject.config) as PageId[], async (id) => {
    const dir = await folder(room, subject, id);
    const check: Check = async (page) => [
      ...gateProblems(subject, page, true, id),
      ...(await checkDrawing(subject, page, {
        dir,
        browser: room.browser,
        whole: true,
        page: id,
      })),
    ];
    let page = innerOf(drawing, id);
    try {
      if (!page) {
        const answer = await room.studio.ask(
          "inner",
          innerPrompt(subject, home, id),
          subject.images.slice(0, 6),
        );
        const parts = answer.get(id);
        if (!parts?.main) throw new Error("the answer has no main part");
        page = {
          ...home,
          texts: { ...withFix(home, { texts: parts.texts ?? "{}" }).texts, ...home.texts },
          css: `${home.css}\n${parts.css ?? ""}`,
          main: parts.main,
        };
      }
      const settled = await settle(room, subject, page, check, { name: id, page: id });
      const sound = withoutTexts(settled.page, textKeys(subject, settled.page, id));
      const missing = settled.problems.some((text) => text.startsWith("missing-content"));
      done.set(id, missing || serious(settled.problems).length > 0 ? null : sound);
    } catch (error) {
      if (options.mayWait && isModelDown(error)) throw error;
      room.log(`drawing ${id}: our own blocks, ${line(error)}`);
      done.set(id, null);
    }
  });
  let next = drawing;
  const reserve: PageId[] = [];
  for (const [id, page] of done) {
    if (page) next = storeInner(next, id, page);
    else reserve.push(id);
  }
  const { reserve: _old, ...rest } = next;
  const pages = Object.fromEntries(
    Object.entries(rest.pages).filter(([id]) => !reserve.includes(id as PageId)),
  );
  return { ...rest, pages, ...(reserve.length > 0 ? { reserve } : {}) };
}

/** The drawing with the colors the client asked for later; what is stored stays as approved. */
export function colored(drawing: SiteDrawing, config: SiteConfig13): SiteDrawing {
  const palette = config.design.identity?.palette;
  const colors = config.design.overrides.colors;
  if (!palette || !colors || Object.keys(colors).length === 0) return drawing;
  return {
    ...drawing,
    tokens: withPalette(drawing.tokens as DrawnPage["tokens"], { ...palette, ...colors }),
  };
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Our sentences follow a new name and a new city; the client's own stay as typed. */
export function renamed(
  drawing: SiteDrawing,
  before: SiteConfig13,
  after: SiteConfig13,
  mine: ReadonlySet<string>,
): SiteDrawing {
  const swaps = [
    [before.business.name, after.business.name],
    [before.business.address.city, after.business.address.city],
  ].filter((pair): pair is [string, string] => !!pair[0] && !!pair[1] && pair[0] !== pair[1]);
  if (swaps.length === 0) return drawing;
  const swap = (texts: Record<string, string>, where: string) =>
    Object.fromEntries(
      Object.entries(texts).map(([key, text]) => [
        key,
        mine.has(`${where}.${key}`)
          ? text
          : swaps.reduce(
              (out, [was, now]) =>
                out.replace(
                  new RegExp(`(?<![\\p{L}\\p{N}])${escaped(was)}(?![\\p{L}\\p{N}])`, "gu"),
                  () => now,
                ),
              text,
            ),
      ]),
    );
  return {
    ...drawing,
    texts: swap(drawing.texts, "drawing.texts"),
    pages: Object.fromEntries(
      Object.entries(drawing.pages).map(([id, page]) => [
        id,
        page && { ...page, texts: swap(page.texts, `drawing.pages.${id}.texts`) },
      ]),
    ),
  };
}

/** New sentences for the same page, after the client told more (or the team asked). */
export async function rewriteTexts(
  room: DrawingRoom,
  subject: SiteSubject,
  drawing: SiteDrawing,
  notes: readonly string[],
  mine: ReadonlySet<string>,
): Promise<SiteDrawing> {
  const home = homeOf(drawing);
  let parts: Partial<Record<Part, string>> | undefined;
  try {
    parts = (await room.studio.ask("texts", textsPrompt(subject, home, notes))).get("home");
  } catch (error) {
    if (!isModelDown(error)) throw error;
    room.log(`drawing texts: kept as they were, ${line(error)}`);
  }
  const written = withFix(home, { texts: parts?.texts ?? "{}" }).texts;
  const texts = Object.fromEntries(
    Object.entries(home.texts).map(([key, text]) => [
      key,
      mine.has(`drawing.texts.${key}`) ? text : written[key] || text,
    ]),
  );
  return { ...drawing, texts };
}

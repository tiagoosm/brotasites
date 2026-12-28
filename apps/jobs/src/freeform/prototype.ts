import { cp, mkdir, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  type DrawingOptions,
  DrawingSession,
  type DrawingTurn,
  type Effort,
  type ModelImage,
  modelPrices,
  type PinnedSkill,
  uploadSkills,
} from "@brotasites/ai";
import {
  brandProblems,
  type DirectionId,
  type DrawnPage,
  type Photo,
  parseAnswer,
  readDrawing,
  withFix,
} from "@brotasites/freeform";
import { type Browser, chromium } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { supabaseStore } from "../supabase-store.js";
import {
  type BusinessId,
  type PreparedBusiness,
  type PrototypeBusiness,
  prepare,
  prepareSite,
  prototypeBusinesses,
  type SiteReader,
} from "./businesses.js";
import { checkDrawing, firstScreenChange } from "./checks.js";
import { CURRENT_WORST_USD, type CurrentSite, currentSites } from "./current.js";
import {
  ARMS,
  type Arm,
  fixPrompt,
  homePrompt,
  innerPrompt,
  problemText,
  samplesPrompt,
  systemFor,
} from "./prompts.js";

// The prototype of the engine where the AI writes the page (E64, step 6). Run by hand as the
// Trigger.dev task "freeform-prototype": three fictional businesses, with no skills, with the
// skills through the API and with the same text in the instructions. One cap for everything.
// With `siteId` it draws a copy of an existing site, which is only read. The product does not use
// any of it.

export const PROTOTYPE_CAP_USD = 20;
export const DRAW_MODEL = "claude-opus-5-6";
export const HELPER_MODEL = "claude-sonnet-5-6";
export const MAX_FIX_ROUNDS = 3;
/** More than this share of the first screen different, and the client would notice. */
export const FIRST_SCREEN_TOLERANCE = 0.005;
/** Not a defect of the drawing: no fix is asked for. */
const NOT_MEASURED = "not-measured";
const MAX_TOKENS = { draw: 48_000, help: 32_000 };
const DIRECTIONS = ["fiel-a-marca", "evolucao", "contraste"] as const satisfies DirectionId[];

export interface PrototypePayload {
  businesses?: BusinessId[];
  arms?: Arm[];
  /** The model and effort that draw the samples and the home page. */
  model?: string;
  effort?: Effort;
  /** The engine of today makes the same businesses too, for the pairs. Its own ceiling is US$ 2. */
  current?: boolean;
  /** Only the three samples, without the home and the inner page. */
  samplesOnly?: boolean;
  capUsd?: number;
  /** A copy of this existing site instead of the fictional businesses (docs/freeform.md). */
  siteId?: string;
  /** With `siteId`: the direction and the inner page; by default the chosen one and the first. */
  choice?: DirectionId;
  page?: string;
}

/** A payload after its checks: only what belongs to an existing site stays optional. */
export type ReadyPayload = Required<Omit<PrototypePayload, "siteId" | "choice" | "page">> &
  Pick<PrototypePayload, "siteId" | "choice" | "page">;

const MODELS = [DRAW_MODEL, HELPER_MODEL];
const EFFORTS: readonly Effort[] = ["low", "medium", "high"];

export function prototypePayload(payload: PrototypePayload): ReadyPayload {
  const known = prototypeBusinesses().map((item) => item.id);
  const { siteId, choice, page } = payload;
  if (siteId !== undefined && !/^[0-9a-f-]{36}$/.test(siteId)) {
    throw new Error("siteId must be a site's id");
  }
  if (siteId && (payload.businesses || payload.current)) {
    throw new Error("siteId goes without businesses and current");
  }
  if (choice !== undefined && !DIRECTIONS.includes(choice)) {
    throw new Error(`choice must be one of ${DIRECTIONS.join(", ")}`);
  }
  const businesses = siteId ? [] : (payload.businesses ?? known);
  const arms = payload.arms ?? (siteId ? (["skills-texto"] as Arm[]) : [...ARMS]);
  const model = payload.model ?? DRAW_MODEL;
  const effort = payload.effort ?? "medium";
  const capUsd = payload.capUsd ?? PROTOTYPE_CAP_USD;
  if ((!siteId && businesses.length === 0) || !businesses.every((id) => known.includes(id))) {
    throw new Error(`businesses must be some of ${known.join(", ")}`);
  }
  if (!arms.every((arm) => ARMS.includes(arm))) {
    throw new Error(`arms must be some of ${ARMS.join(", ")}`);
  }
  if (!MODELS.includes(model)) throw new Error(`model must be one of ${MODELS.join(", ")}`);
  if (!EFFORTS.includes(effort)) throw new Error(`effort must be one of ${EFFORTS.join(", ")}`);
  if (!(capUsd > 0) || capUsd > PROTOTYPE_CAP_USD) {
    throw new Error(`capUsd must be above 0 and at most ${PROTOTYPE_CAP_USD}`);
  }
  return {
    businesses: [...new Set(businesses)],
    arms: [...new Set(arms)],
    model,
    effort,
    current: payload.current ?? false,
    samplesOnly: payload.samplesOnly ?? false,
    capUsd,
    ...(siteId ? { siteId } : {}),
    ...(siteId && choice ? { choice } : {}),
    ...(siteId && page ? { page } : {}),
  };
}

export class CapReached extends Error {}

/**
 * The cap. Before each request its worst case is set aside, so requests running at the same time
 * cannot pass it together; what was not used comes back when the answer arrives.
 */
export class Purse {
  spentUsd = 0;
  private reservedUsd = 0;
  stopped = false;

  constructor(readonly capUsd: number) {}

  async spend<T>(worstUsd: number, call: () => Promise<{ value: T; costUsd: number }>): Promise<T> {
    if (this.stopped || this.spentUsd + this.reservedUsd + worstUsd > this.capUsd) {
      this.stopped = true;
      throw new CapReached(`The next request could pass the cap of US$ ${this.capUsd}`);
    }
    this.reservedUsd += worstUsd;
    try {
      const { value, costUsd } = await call();
      this.spentUsd += costUsd;
      return value;
    } finally {
      this.reservedUsd -= worstUsd;
    }
  }
}

export interface Session {
  readonly spentUsd: number;
  send(prompt: string, images?: ModelImage[]): Promise<DrawingTurn>;
  close(): Promise<string[]>;
}

export interface PrototypeDeps {
  open(options: Omit<DrawingOptions, "apiKey">): Session;
  skills(): Promise<PinnedSkill[]>;
  /** Today's engine on these businesses (current.ts). */
  current(businesses: PrototypeBusiness[], browser: Browser): Promise<CurrentSite[]>;
  /** Reads an existing site, for `siteId`. */
  site(): SiteReader;
  browser(): Promise<Browser>;
  log(message: string): void;
}

/** The most one request can cost: the whole prompt written to the cache and a full answer. */
function worstCase(
  model: string,
  characters: number,
  images: number,
  maxTokens: number,
  tools: boolean,
) {
  const price = modelPrices[model];
  if (!price) throw new Error(`No price for ${model}`);
  const input = characters / 3 + images * 2500;
  // Reading the skills sends the prompt again, from the cache, a few times.
  const reads = tools ? 6 : 0;
  return (
    (input * (price.cacheWrite + reads * price.cacheRead) + maxTokens * price.output) / 1_000_000
  );
}

/** One conversation whose every request goes through the purse. */
class Talk {
  private characters: number;
  private images = 0;
  costUsd = 0;
  toolCalls = 0;

  constructor(
    private readonly session: Session,
    private readonly purse: Purse,
    private readonly options: Omit<DrawingOptions, "apiKey"> & { maxTokens: number },
  ) {
    this.characters = options.system.length;
  }

  async send(prompt: string, images: ModelImage[] = []): Promise<string> {
    this.characters += prompt.length;
    this.images += images.length;
    const { modelId, maxTokens, skills } = this.options;
    const worst = worstCase(modelId, this.characters, this.images, maxTokens, !!skills?.length);
    const result = await this.purse.spend(worst, async () => {
      const before = this.session.spentUsd;
      let turn: DrawingTurn | undefined;
      let error: unknown;
      try {
        turn = await this.session.send(prompt, images);
      } catch (cause) {
        error = cause;
      }
      const known = this.session.spentUsd - before;
      // A request that broke with no bill (a dropped connection) may have cost anything.
      const costUsd = turn || known > 0 ? known : worst;
      this.costUsd += costUsd;
      return { value: { turn, error }, costUsd };
    });
    if (!result.turn) throw result.error;
    this.toolCalls += result.turn.toolCalls;
    this.characters += result.turn.text.length + result.turn.usage.outputTokens * 3;
    return result.turn.text;
  }

  close(): Promise<string[]> {
    return this.session.close();
  }
}

/** At most `limit` at the same time: Chromium shares the machine. */
function gate(limit: number) {
  let running = 0;
  const waiting: (() => void)[] = [];
  return async <T>(work: () => Promise<T>): Promise<T> => {
    if (running >= limit) await new Promise<void>((go) => waiting.push(go));
    else running++;
    try {
      return await work();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else running--;
    }
  };
}

export interface PageResult {
  /** The drawing as it ended, to be rendered again anywhere. */
  page: DrawnPage | null;
  /** What was wrong at first, and after each fix. Empty at the end: it passed. */
  problems: string[][];
  rounds: number;
  passed: boolean;
}

export interface Stage {
  costUsd: number;
  seconds: number;
}

export interface SiteResult {
  business: string;
  arm: Arm;
  model: string;
  effort: Effort;
  choice: DirectionId;
  samples: Partial<Record<DirectionId, PageResult>>;
  home?: PageResult;
  inner?: PageResult & { id: string };
  /** Share of the first screen that changed from the sample to the home page. */
  firstScreenChange?: number;
  stages: Partial<
    Record<"samples" | "samplesFix" | "home" | "homeFix" | "inner" | "innerFix", Stage>
  >;
  toolCalls: number;
  error?: string;
}

export interface Subject {
  business: PreparedBusiness["business"];
  config: PreparedBusiness["config"];
  photos: [string, Photo][];
  links: PreparedBusiness["links"];
  /** The cleaned images by file name, in base64. */
  files: Record<string, string>;
}

export interface PrototypeRun {
  payload: ReadyPayload;
  /** With `siteId`: what is needed to render the drawings again elsewhere. */
  subject?: Subject;
  sites: SiteResult[];
  current: CurrentSite[];
  spentUsd: number;
  stopped: boolean;
  /** Files left in Anthropic's Files API that could not be deleted. */
  leftFiles: string[];
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export async function runPrototype(
  input: PrototypePayload,
  deps: PrototypeDeps,
): Promise<PrototypeRun> {
  const payload = prototypePayload(input);
  const purse = new Purse(payload.capUsd);
  const root = await mkdtemp(join(tmpdir(), "freeform-"));
  const browser = await deps.browser();
  const inBrowser = gate(3);
  const leftFiles: string[] = [];
  try {
    const skills = payload.arms.includes("skills-api") ? await deps.skills() : [];
    const prepared = new Map<string, PreparedBusiness>();
    let subject: Subject | undefined;
    if (payload.siteId) {
      const dir = join(root, "site", "images");
      const copy = await prepareSite(deps.site(), payload.siteId, dir, payload);
      prepared.set(copy.business.id, copy);
      const files: Subject["files"] = {};
      for (const name of await readdir(dir)) {
        if (name.endsWith("-em-pe.webp")) continue;
        files[name] = (await readFile(join(dir, name))).toString("base64");
      }
      const { business, config, links } = copy;
      subject = { business, config, photos: [...copy.photos], links, files };
    }
    for (const business of prototypeBusinesses()) {
      if (!payload.businesses.includes(business.id)) continue;
      prepared.set(business.id, await prepare(business, join(root, business.id, "images")));
    }

    const open = (options: {
      model: string;
      effort: Effort;
      system: string;
      skills?: PinnedSkill[];
      maxTokens: number;
    }) => {
      const full = {
        modelId: options.model,
        effort: options.effort,
        system: options.system,
        maxTokens: options.maxTokens,
        ...(options.skills?.length ? { skills: options.skills } : {}),
      };
      return new Talk(deps.open(full), purse, full);
    };

    const site = async (business: PreparedBusiness, arm: Arm): Promise<SiteResult> => {
      const { id, choice, page: innerId } = business.business;
      const result: SiteResult = {
        business: id,
        arm,
        model: payload.model,
        effort: payload.effort,
        choice,
        samples: {},
        stages: {},
        toolCalls: 0,
      };
      const folder = async (name: string) => {
        const dir = join(root, `${id}-${arm}`, name, "site");
        await mkdir(dir, { recursive: true });
        await cp(join(root, id, "images"), join(dir, "images"), { recursive: true });
        return dir;
      };
      const stage = async <T>(
        name: keyof SiteResult["stages"],
        work: () => Promise<{ value: T; costUsd: number }>,
      ): Promise<T> => {
        const start = Date.now();
        const { value, costUsd } = await work();
        const seconds = Math.round((Date.now() - start) / 1000);
        const before = result.stages[name] ?? { costUsd: 0, seconds: 0 };
        result.stages[name] = {
          costUsd: before.costUsd + costUsd,
          seconds: Math.max(before.seconds, seconds),
        };
        return value;
      };

      /** Checks a page and has the helper model fix it, at most MAX_FIX_ROUNDS times. */
      const settle = async (
        name: "samplesFix" | "homeFix" | "innerFix",
        first: DrawnPage,
        check: (page: DrawnPage) => Promise<string[]>,
        innerPage?: string,
      ): Promise<PageResult> => {
        let page = first;
        // A check that breaks must not throw away a drawing already paid for: the page did not
        // pass, and the reason stays in the result.
        const measure = async (current: DrawnPage): Promise<string[]> => {
          try {
            return await check(current);
          } catch (error) {
            const why = message(error).split("\n")[0];
            deps.log(`${id} ${arm} ${name}: not measured, ${why}`);
            result.error = `not measured: ${why}`;
            return [`${NOT_MEASURED}: ${why}`];
          }
        };
        const problems = [await measure(page)];
        const last = () => problems.at(-1) as string[];
        const helper = open({
          model: HELPER_MODEL,
          effort: "medium",
          system: systemFor("sem-skills"),
          maxTokens: MAX_TOKENS.help,
        });
        let rounds = 0;
        try {
          while (last().some((text) => !text.startsWith(NOT_MEASURED)) && rounds < MAX_FIX_ROUNDS) {
            const prompt = fixPrompt(business, page, last(), {
              first: rounds === 0,
              ...(innerPage ? { page: innerPage } : {}),
            });
            rounds++;
            page = await stage(name, async () => {
              const before = helper.costUsd;
              const answer = parseAnswer(await helper.send(prompt));
              return {
                value: withFix(page, answer.get("pagina")),
                costUsd: helper.costUsd - before,
              };
            });
            problems.push(await measure(page));
          }
        } catch (error) {
          // The page as it was still counts; what stopped the fixing goes with it.
          result.error = message(error);
        } finally {
          leftFiles.push(...(await helper.close()));
        }
        return { page, problems, rounds, passed: last().length === 0 };
      };

      const artist = open({
        model: payload.model,
        effort: payload.effort,
        system: systemFor(arm),
        maxTokens: MAX_TOKENS.draw,
        ...(arm === "skills-api" ? { skills } : {}),
      });
      const draw = (name: "samples" | "home", prompt: string, images: ModelImage[] = []) =>
        stage(name, async () => {
          const before = artist.costUsd;
          const text = await artist.send(prompt, images);
          return { value: parseAnswer(text), costUsd: artist.costUsd - before };
        });
      const colors = business.config.brand.brandColors;
      try {
        // 1. The three samples, in one answer so they are made to differ.
        const answer = await draw("samples", samplesPrompt(business), business.images);
        await Promise.all(
          DIRECTIONS.map(async (direction) => {
            const { page, problems } = readDrawing(answer.get(direction), direction, colors);
            if (!page) {
              result.samples[direction] = {
                page: null,
                problems: [problems.map(problemText)],
                rounds: 0,
                passed: false,
              };
              return;
            }
            const dir = await folder(direction);
            result.samples[direction] = await settle("samplesFix", page, async (current) => [
              ...brandProblems(direction, colors, current.tokens).map(problemText),
              ...(await inBrowser(() =>
                checkDrawing(business, current, { dir, browser, whole: false }),
              )),
            ]);
          }),
        );
        const sample = result.samples[choice]?.page;
        deps.log(`${id} ${arm}: samples done, US$ ${purse.spentUsd.toFixed(2)} so far`);
        if (payload.samplesOnly || !sample) return result;

        // 2. The home page grows from the chosen sample, whose first screen must not move.
        const more = (await draw("home", homePrompt(choice, sample))).get("home");
        const start: DrawnPage = {
          ...sample,
          texts: { ...withFix(sample, { texts: more?.texts ?? "{}" }).texts, ...sample.texts },
          css: `${sample.css}\n${more?.css ?? ""}`,
          main: `${sample.main}\n${more?.main ?? ""}`,
          footer: more?.footer ?? "",
        };
        const homeDir = await folder("home");
        const sampleDir = join(root, `${id}-${arm}`, choice, "site");
        result.home = await settle("homeFix", start, (current) =>
          inBrowser(async () => {
            const found = await checkDrawing(business, current, {
              dir: homeDir,
              browser,
              whole: true,
            });
            const change = await firstScreenChange(browser, sampleDir, homeDir);
            result.firstScreenChange = change;
            if (change > FIRST_SCREEN_TOLERANCE) {
              found.push(
                `first-screen: ${(change * 100).toFixed(1)}% of the first screen is not as in the sample the client chose; the CSS of the new sections must not reach it`,
              );
            }
            return found;
          }),
        );
        deps.log(`${id} ${arm}: home done, US$ ${purse.spentUsd.toFixed(2)} so far`);

        // 3. After the payment: an inner page, by the cheaper model, from the home page.
        const home = result.home.page as DrawnPage;
        const helper = open({
          model: HELPER_MODEL,
          effort: "medium",
          system: systemFor(arm === "skills-api" ? "skills-texto" : arm),
          maxTokens: MAX_TOKENS.help,
        });
        const parts = await stage("inner", async () => {
          const text = await helper.send(innerPrompt(business, home, innerId), business.images);
          return { value: parseAnswer(text).get(innerId), costUsd: helper.costUsd };
        });
        leftFiles.push(...(await helper.close()));
        const innerDir = await folder("inner");
        const inner = await settle(
          "innerFix",
          {
            ...home,
            texts: { ...withFix(home, { texts: parts?.texts ?? "{}" }).texts, ...home.texts },
            css: `${home.css}\n${parts?.css ?? ""}`,
            main: parts?.main ?? "",
          },
          (current) =>
            inBrowser(() =>
              checkDrawing(business, current, {
                dir: innerDir,
                browser,
                whole: true,
                page: innerId,
              }),
            ),
          innerId,
        );
        result.inner = { ...inner, id: innerId };
        deps.log(`${id} ${arm}: inner page done, US$ ${purse.spentUsd.toFixed(2)} so far`);
      } catch (error) {
        // Whatever broke, what was drawn so far goes back with the reason.
        result.error = message(error);
      } finally {
        result.toolCalls = artist.toolCalls;
        leftFiles.push(...(await artist.close()));
      }
      return result;
    };

    const sites = await Promise.all(
      [...prepared.values()].flatMap((business) => payload.arms.map((arm) => site(business, arm))),
    );
    // Last and one at a time: it only makes the pairs, the drawings are what the cap is for.
    const current: CurrentSite[] = [];
    if (payload.current) {
      for (const business of prototypeBusinesses()) {
        if (!prepared.has(business.id)) continue;
        try {
          current.push(
            ...(await purse.spend(CURRENT_WORST_USD, async () => {
              const value = await deps.current([business], browser);
              return { value, costUsd: value.reduce((sum, item) => sum + item.costUsd, 0) };
            })),
          );
        } catch (error) {
          deps.log(`${business.id} current: ${message(error)}`);
        }
      }
    }
    return {
      payload,
      ...(subject ? { subject } : {}),
      sites,
      current,
      spentUsd: purse.spentUsd,
      stopped: purse.stopped,
      leftFiles,
    };
  } finally {
    await browser.close();
    await rm(root, { recursive: true, force: true });
  }
}

/** Live sessions with the task's key. */
export function prototypeDepsFromEnv(env: Record<string, string | undefined>): PrototypeDeps {
  const apiKey = env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("Set ANTHROPIC_API_KEY.");
  const executablePath = env.PW_CHROMIUM;
  return {
    open: (options) => new DrawingSession({ ...options, apiKey }),
    skills: () => uploadSkills({ apiKey }),
    current: (businesses, browser) => currentSites(businesses, browser, env),
    site: () => {
      const url = env.SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL;
      const key = env.SUPABASE_SECRET_KEY;
      if (!url || !key) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY.");
      return supabaseStore(createClient(url, key, { auth: { persistSession: false } }));
    },
    browser: () =>
      chromium.launch({
        args: ["--disable-dev-shm-usage"],
        ...(executablePath ? { executablePath } : {}),
      }),
    log: (text) => console.log(text),
  };
}

import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { type AiDirector, type CopyResult, copyFromConfig, reuseCopy } from "@brotasites/ai";
import { brandColorUsage, brandRuleBroken, variants as catalogVariants } from "@brotasites/catalog";
import {
  activeVariants,
  applyOverrides,
  avoidFor,
  choicesOfIdentity,
  compositionKey,
  DeterministicEngine,
  type EngineInput,
  finishDirections,
} from "@brotasites/engine";
import { paletteOf, storeHome } from "@brotasites/freeform";
import { buildStaticSite } from "@brotasites/generator";
import {
  type BrowserResult,
  type ComplianceChecker,
  type ReviewerAgent,
  reviewSite,
  SimulatedCritic,
} from "@brotasites/reviewer";
import {
  AI_CEILING_ERROR,
  aiCeilingWaitMessage,
  clientFixMessage,
  maskJobError,
  REVIEW_INCIDENT_MESSAGE,
} from "@brotasites/schema/job-error";
import { heroPhotoAnswer, priceProblem } from "@brotasites/schema/v1.2";
import {
  type AnySiteConfig,
  familyOf,
  formToSiteConfig13,
  isEmptyFeedback,
  redoFeedbackSchema,
  type SiteConfig13,
  safeParseAnySiteConfig,
  sectionsOf,
  withClientEdits,
} from "@brotasites/schema/v1.3";
import { runCascade } from "./cascade.js";
import { DRAWN_COMPOSITION } from "./catalog-learning.js";
import {
  buildDrawn,
  CeilingWait,
  drawingFor,
  finishDrawn,
  reportReserve,
  samplesFor,
  writeDrawn,
} from "./freeform/flow.js";
import type { DrawingDeps } from "./freeform/studio.js";
import { logoNeedsLight, withImmersive } from "./immersive.js";
import { withSmartLogo } from "./logo-brand.js";
import { forDirection } from "./name-hero.js";
import type { PreviewHost, Publisher } from "./previews.js";
import type { Purger } from "./purge.js";
import type { Screenshotter } from "./screenshots.js";
import type { DirectionRecord, Job, JobKind, PipelineStore, SiteRecord } from "./store.js";
import { prepareWorkspace, type Workspace } from "./workspace.js";

// The generation pipeline (docs/product.md, Site status):
//   directions: photos cleaned, the AI art director (or the engine) draws the 3 directions,
//               each is built and photographed for its card -> awaiting_direction_choice;
//   build:      the chosen direction locks, the AI rewrites the text, the reviewer checks and
//               fixes (E56 PR 3: the gates and the cascade), the finished site goes to a
//               private preview -> awaiting_approval (E64: never a person's approval), or
//               needs_attention when the cascade could not solve a problem;
//   publish:    after a confirmed payment, the site goes live on R2 -> live.
// A failed job runs again with growing waits (RETRY_WAITS); then the site goes to needs_attention
// and the admin queue.

export interface PipelineDeps {
  store: PipelineStore;
  ai: AiDirector;
  agent: ReviewerAgent;
  previews: PreviewHost;
  /** Without it (no R2 yet), paid sites wait in "publishing". */
  publisher?: Publisher;
  screenshot: Screenshotter;
  /** The reviewer's browser checks; its own Chromium by default. */
  browserChecks?: (site: { distDir: string; base?: string }) => Promise<BrowserResult>;
  build?: typeof buildStaticSite;
  /** Removes a deleted site's files from R2 and KV (E15); without R2 the cleanups wait. */
  purger?: Purger;
  /** E56 PR 3: the compliance task; without it, the gates decide alone. */
  compliance?: ComplianceChecker;
  /** E64: which engine makes a new round of directions; the catalog without it. */
  engine?: "drawn" | "catalog";
  /** E64: the model and the browser of the drawn sites. */
  drawing?: DrawingDeps;
  log?: (message: string) => void;
  /**
   * E39: values of the environment's secrets, masked by value in the stored error (shapes such
   * as sk-, eyJ and Bearer are masked anyway).
   */
  secrets?: readonly string[];
  /** E46: the variable names the build step is missing (missingBuildEnv); it stops at once. */
  missingEnv?: readonly string[];
}

const simulatedCritic = new SimulatedCritic();

export const JOB_KINDS: JobKind[] = ["directions", "build", "publish"];

// E46: needs_attention now means a technical problem (a failed job, or a measured defect the
// reviewer could not fix), or something only the client can change (E64). Never an opinion.
const ATTENTION_MESSAGE =
  "Tivemos um problema técnico ao montar o seu site. Nossa equipe já foi avisada e responde por aqui.";

/**
 * E56 PR 3: the cascade's incident (all three steps failed). The client reads that the site is
 * being finished; the team sees it in "Hoje" and in the alert email.
 */
export const INCIDENT_MESSAGE = REVIEW_INCIDENT_MESSAGE;

export class JobError extends Error {}

/** E64: a failure another attempt cannot change (an answer, a variable or a payment missing). */
export class FinalJobError extends JobError {}

/** E64: the client has to change an answer first; the message says what. */
export class ClientFixError extends FinalJobError {}

/** The form asks for these too; a draft saved some other way stops here, before any AI call. */
function checkAnswers(draft: SiteRecord["draft"]): void {
  const problem = priceProblem(draft);
  if (problem) throw new ClientFixError(problem);
}

/** E64: seconds to wait after each failed attempt; after the last one the site needs the team. */
export const RETRY_WAITS = [30, 120, 600, 1800] as const;

/** How long to wait after this many attempts, or null when there are no more. */
export function retryDelaySeconds(attempts: number): number | null {
  return RETRY_WAITS[attempts - 1] ?? null;
}

function engineInputOf(site: SiteRecord, workspace: Workspace): EngineInput {
  const business = site.draft.business ?? {};
  const family = familyOf(business.category);
  if (!family || !business.name || !business.city || !business.category) {
    throw new FinalJobError("Respostas incompletas: falta nome, tipo de negócio ou cidade.");
  }
  return {
    name: business.name,
    city: business.city,
    category: business.category,
    family,
    feelings: site.draft.brand?.feelings ?? [],
    brandColors: site.draft.brand?.brandColors ?? [],
    extractedBrandColors: workspace.logoColors,
    photoEvidence: workspace.photoEvidence,
    logoEvidence: workspace.logoEvidence,
    hasLogo: Boolean(
      site.draft.brand?.logoAsset && workspace.assets.has(site.draft.brand.logoAsset),
    ),
    photos: workspace.photoEvidence.length === 0 ? "none" : workspace.strongPhoto ? "good" : "weak",
    ...heroPhotoInput(site, workspace),
    sections: ["hero", ...sectionsOf(site.draft)],
    drawnSections: formToSiteConfig13(site.draft, { availableAssets: workspace.assets })
      .sections.filter((section) => section.enabled)
      .map((section) => section.id),
    round: site.round,
  };
}

/** E58 PR 3: what the immersive hero's eligibility needs: the hero photo and the logo. */
function heroPhotoInput(
  site: SiteRecord,
  workspace: Workspace,
): Pick<EngineInput, "heroPhoto" | "heroHasPhoto" | "logoNeedsLight"> {
  const answer = heroPhotoAnswer(site.draft, { availableAssets: workspace.assets });
  const facts = answer ? workspace.photoFacts.get(answer.assetId) : undefined;
  return {
    ...(!facts && workspace.photoEvidence.length > 0 ? { heroHasPhoto: false as const } : {}),
    ...(facts ? { heroPhoto: { strong: facts.strong, orientation: facts.orientation } } : {}),
    ...(logoNeedsLight(workspace.logoFacts) ? { logoNeedsLight: true } : {}),
  };
}

/** The answers as a config; a refusal here is our bug, never the client's. */
function parsedAnswers(input: unknown): AnySiteConfig {
  const parsed = safeParseAnySiteConfig(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new FinalJobError(
      `As respostas não formam um site válido: ${issue?.path.join(".")} ${issue?.message ?? ""}`,
    );
  }
  return parsed.data;
}

/**
 * E59 PR 5: the composition the last build ended with (the reviewer may have swapped a variant),
 * so a new phone number never moves the page. Colors and the rest stay the chosen direction's.
 */
function withLastComposition(config: AnySiteConfig, last: AnySiteConfig): AnySiteConfig {
  const identity = config.design.identity;
  const kept = last.design.identity;
  if (
    !identity ||
    !kept ||
    config.design.approvedDirectionId !== last.design.approvedDirectionId ||
    config.design.round !== last.design.round
  ) {
    return config;
  }
  const { layouts: _drawn, ...rest } = identity;
  return {
    ...config,
    design: {
      ...config.design,
      identity: {
        ...rest,
        heroVariant: kept.heroVariant,
        sectionVariants: { ...identity.sectionVariants, ...kept.sectionVariants },
        ...(kept.layouts ? { layouts: kept.layouts } : {}),
      },
    },
  } as AnySiteConfig;
}

/** The site's files: the catalog's build, and over it the drawn pages when the site has them. */
async function buildSite(
  deps: PipelineDeps,
  site: SiteRecord,
  workspace: Workspace,
  config: AnySiteConfig,
  outName: string,
  options: { base?: string; preview: boolean },
): Promise<string> {
  const base = options.base ?? "/";
  if (config.schemaVersion !== "1.3" || !config.drawing) {
    return build(deps, workspace, config, outName, base);
  }
  const under = await build(deps, workspace, config, `${outName}-under`);
  return writeDrawn(deps, site, workspace, config, { ...options, under, outName, base });
}

const noMoreAttempts = (job: Job) => retryDelaySeconds(job.attempts) === null;

async function build(
  deps: PipelineDeps,
  workspace: Workspace,
  config: object,
  outName: string,
  base = "/",
) {
  const configPath = await workspace.writeConfig(config);
  const outDir = join(workspace.dir, outName);
  const cache = join(workspace.dir, ".image-cache");
  const result = await (deps.build ?? buildStaticSite)(configPath, outDir, base, cache);
  if (!result.ok) throw new JobError(`O build falhou:\n${result.log.slice(-2000)}`);
  return outDir;
}

export async function runDirections(deps: PipelineDeps, job: Job): Promise<void> {
  const { store } = deps;
  const site = await store.loadSite(job.siteId);
  if (site.status !== "generating_directions") return;
  checkAnswers(site.draft);
  const workspace = await prepareWorkspace(store, site.id, site.draft.content);
  try {
    for (const warning of workspace.warnings)
      await store.addEvent(site.id, "photo_warning", warning);
    // E41: a redo keeps away from every earlier round and follows what the client did not like
    // (the job's payload, from the platform; validated again here).
    const before = (await store.listDirections(site.id)).filter(
      (direction) => direction.round < site.round,
    );
    const previous = before.map((direction) => ({
      round: direction.round,
      identity: direction.identity,
    }));
    const feedback = redoFeedbackSchema.safeParse(job.payload.feedback ?? undefined);
    const input: EngineInput = {
      ...engineInputOf(site, workspace),
      ...(previous.length > 0 ? { previous } : {}),
      ...(site.round > 0 && feedback.success && !isEmptyFeedback(feedback.data)
        ? { feedback: feedback.data }
        : {}),
    };
    const weights = await store.catalogWeights();
    // E64: the AI draws the samples. The engine alone still makes the three directions: their
    // identity (the colors become the sample's) and what stands in for a sample left out.
    const samples =
      deps.engine === "drawn" && deps.drawing
        ? await samplesFor(
            deps,
            site,
            workspace,
            parsedAnswers(
              formToSiteConfig13(site.draft, { availableAssets: workspace.assets }),
            ) as SiteConfig13,
            {
              ...(site.round > 0 && feedback.success ? { feedback: feedback.data } : {}),
              before,
              last: noMoreAttempts(job),
            },
          )
        : {};
    const drawn =
      Object.keys(samples).length > 0
        ? {
            ...(await new DeterministicEngine(
              store.registry,
              activeVariants(catalogVariants, weights),
            ).generateDirections({ siteId: site.id, input, weights })),
            source: "engine" as const,
          }
        : await deps.ai.generateDirections({
            siteId: site.id,
            accountId: site.ownerId,
            input,
            weights,
          });
    // E57 PR 2: the logo's letters, once per logo, then every direction is marked smartLogo
    // and "Do seu jeito" takes the closest font above the bar ("Outras fontes" still wins).
    const fontMatch =
      input.hasLogo && workspace.logoPng
        ? await deps.ai.logoStyle({
            png: workspace.logoPng.data,
            hash: workspace.logoPng.hash,
            siteId: site.id,
            accountId: site.ownerId,
          })
        : null;
    const avoidFonts = avoidFor(input.feedback?.reasons ?? [], input.previous ?? []).fontPairs;
    const result = {
      ...drawn,
      directions: finishDirections(drawn.directions, fontMatch, avoidFonts),
    };

    const photographed = async (id: string, outDir: string) => {
      const screenshots: string[] = [];
      for (const shot of await deps.screenshot(outDir)) {
        const path = `${site.id}/${site.round}/${id}-${shot.width}.png`;
        await store.uploadRender(path, shot.png, "image/png");
        screenshots.push(path);
      }
      return screenshots;
    };
    const saved: Omit<DirectionRecord, "id" | "siteId" | "round">[] = [];
    for (const direction of result.directions) {
      const sample = samples[direction.id];
      if (sample) {
        const identity = { ...direction.identity, palette: paletteOf(sample.page.tokens) };
        saved.push({
          direction: direction.id,
          identity,
          features: direction.features,
          source: "ai" as const,
          screenshots: await photographed(direction.id, sample.dir),
          compositionKey: DRAWN_COMPOSITION,
          drawing: storeHome(sample.page),
        });
        continue;
      }
      const config = withImmersive(
        forDirection(
          withSmartLogo(
            formToSiteConfig13(site.draft, {
              identity: direction.identity,
              availableAssets: workspace.assets,
              round: site.round,
              seed: result.seed,
            }),
            direction.features,
            workspace.logoFacts,
          ),
          direction.features,
        ),
        workspace.photoFacts,
        logoNeedsLight(workspace.logoFacts),
      );
      const outDir = await build(deps, workspace, config, `direction-${direction.id}`);
      saved.push({
        direction: direction.id,
        identity: direction.identity,
        features: direction.features,
        source: result.source,
        screenshots: await photographed(direction.id, outDir),
        compositionKey: compositionKey(choicesOfIdentity(direction.identity)),
      });
    }
    await store.saveDirections(site.id, site.round, saved);
    // The site's first direction stands for it in the registry until the client chooses.
    const first = result.directions[0];
    if (first) await deps.ai.recordApproved(site.id, input.family, input.city, first);
    await store.updateSite(site.id, { status: "awaiting_direction_choice", statusMessage: null });
    await store.addEvent(
      site.id,
      "directions_ready",
      "As 3 direções estão prontas. Escolha a sua em Meus sites.",
    );
  } finally {
    await workspace.dispose();
  }
}

/** E46: the message for missing variables; JOB_ERROR_CAUSES ("missing-env") explains it. */
export function missingEnvMessage(names: readonly string[]): string {
  return `Faltam variáveis no ambiente das tarefas: ${names.join(", ")}. Confira em Trigger.dev > Production > Environment Variables.`;
}

/**
 * E46: "Liberar para o cliente" in the admin. A site the review held for a measured problem
 * (never a gate, security nor an invalid config, checked by the platform) goes to the client as the
 * reviewer left it: the last config, no new copy nor review, a private preview.
 */
async function releaseReviewed(deps: PipelineDeps, site: SiteRecord): Promise<void> {
  const { store } = deps;
  if (!site.config) throw new FinalJobError("Não há site montado para liberar.");
  const workspace = await prepareWorkspace(store, site.id, site.draft.content);
  try {
    const token = site.previewToken ?? randomBytes(24).toString("base64url");
    const outDir = await buildSite(deps, site, workspace, site.config, "preview", {
      base: deps.previews.base(site.id, token),
      preview: !(await store.hasPaidPublish(site.id)),
    });
    await deps.previews.upload(site.id, token, outDir);
    await store.updateSite(site.id, {
      status: "awaiting_approval",
      statusMessage: null,
      previewToken: token,
      editsBuilt: site.draft,
    });
    await store.addEvent(site.id, "site_built", "Seu site está pronto para você conferir.");
  } finally {
    await workspace.dispose();
  }
}

export async function runBuild(deps: PipelineDeps, job: Job): Promise<void> {
  const { store } = deps;
  const site = await store.loadSite(job.siteId);
  if (site.status !== "building") return;
  if (deps.missingEnv && deps.missingEnv.length > 0) {
    throw new FinalJobError(missingEnvMessage(deps.missingEnv));
  }
  if (job.payload.release === true) {
    await releaseReviewed(deps, site);
    return;
  }
  const direction = site.approvedDirection
    ? await store.getDirection(site.approvedDirection)
    : null;
  if (!direction) throw new FinalJobError("A direção escolhida não foi encontrada.");
  checkAnswers(site.draft);
  const workspace = await prepareWorkspace(store, site.id, site.draft.content);
  try {
    for (const warning of workspace.warnings)
      await store.addEvent(site.id, "photo_warning", warning);
    const caller = { siteId: site.id, accountId: site.ownerId };
    // E56 PR 5b: new builds are 1.3 (with no page on, the landing page it always was).
    const drawn = parsedAnswers(
      formToSiteConfig13(
        { ...site.draft, site: { subdomain: site.subdomain ?? site.draft.site?.subdomain } },
        {
          identity: direction.identity,
          approvedDirectionId: direction.direction,
          availableAssets: workspace.assets,
          round: direction.round,
          seed: `${site.id}|${direction.round}`,
        },
      ),
    );
    // A person's change request (admin queue) reaches the copy step as notes.
    const adminNotes = Array.isArray(job.payload.adminNotes)
      ? job.payload.adminNotes.filter((note): note is string => typeof note === "string")
      : [];
    // E59 PR 5: a rebuild keeps the site's text and composition, and calls no model for them,
    // unless the client told more about the business, the team asked for another text or the
    // last build was refused (its text never passed the review, so it is not one to keep).
    const last =
      job.payload.rebuild === true &&
      adminNotes.length === 0 &&
      !site.draft.edits?.rewrite &&
      !(await store.lastBuildHeld(site.id))
        ? site.config
        : null;
    const answers = last ? withLastComposition(drawn, last) : drawn;
    // E57 PR 1: where each chosen color is used, recorded only for a direction drawn in exact
    // mode that still holds them. A direction drawn before E57 has no marker, even when it kept
    // the colors ("Fiel à marca" often did): it keeps its look and gets no record.
    // E59 PR 2: the other two directions record their rule the same way.
    const brandColors = answers.brand.brandColors;
    const { palette } = direction.identity;
    const rule = direction.features.exactBrand ? "exact" : direction.features.brandRule;
    if (
      answers.schemaVersion === "1.3" &&
      rule &&
      brandColors.length > 0 &&
      !brandRuleBroken(rule, brandColors, palette)
    ) {
      answers.brand = {
        ...answers.brand,
        colorUsage: brandColorUsage(brandColors, palette, rule),
      };
    }
    // Colors changed after approval: kept with AA contrast, the identity itself stays locked.
    const colors = site.draft.colorOverrides;
    const overridden =
      colors && Object.keys(colors).length > 0
        ? {
            ...answers,
            design: applyOverrides(
              answers.design,
              { colors },
              {
                repair: true,
                ...(answers.schemaVersion === "1.3" && answers.brand.colorUsage
                  ? { brandColors, keepPage: rule === "contrast" }
                  : {}),
              },
            ),
          }
        : answers;
    // E57 PR 2: on the palette as it ends, for directions drawn after the smart logo only.
    // E58 PR 2: the name hero, for directions drawn after it only.
    const styled =
      overridden.schemaVersion === "1.3"
        ? withImmersive(
            forDirection(
              withSmartLogo(overridden, direction.features, workspace.logoFacts),
              direction.features,
            ),
            workspace.photoFacts,
            logoNeedsLight(workspace.logoFacts),
          )
        : overridden;
    const form = withClientEdits(styled, site.draft);
    const input = engineInputOf(site, workspace);
    await deps.ai.recordApproved(site.id, input.family, input.city, {
      id: direction.direction,
      label: direction.direction,
      seed: form.design.seed,
      identity: direction.identity,
      features: direction.features,
    });
    await store.registry.markApproved(site.id);

    const copy: Omit<CopyResult, "source"> & { source: CopyResult["source"] | "kept" } = last
      ? {
          config: reuseCopy(form, last),
          source: "kept",
          costUsd: 0,
          warnings: [],
          editor: "off",
          thin: false,
        }
      : await deps.ai.writeCopy(form, caller, { notes: adminNotes });
    // The compliance task reads what changed; the same text was read when it was written.
    const sameText =
      last !== null &&
      JSON.stringify(copyFromConfig(copy.config)) === JSON.stringify(copyFromConfig(last));
    let reviewBuilds = 0;
    // Each reviewer call goes to the cost log too (E24), best effort.
    const agent: ReviewerAgent = {
      review: async (input) => {
        // E56 PR 7: the critic pays per page; past the account's ceiling
        // it is the simulated one (opinion never holds a site, so nothing is lost but taste).
        // E59 PR 5: nor for a text the client typed: opinion is for what the AI wrote.
        const critic = !last && (await deps.ai.balance(caller)).open ? deps.agent : simulatedCritic;
        const result = await critic.review(input);
        // E56 PR 7: the first pass and the final critic, each on its own task and model.
        for (const call of result.calls ?? []) {
          await deps.ai.logCall({
            task: call.task,
            model: call.model,
            usage: call.usage,
            costUsd: call.costUsd,
            ...caller,
          });
        }
        return result;
      },
    };
    const compliance: ComplianceChecker | undefined =
      !sameText && deps.compliance
        ? {
            check: async (input) => {
              const result = await (deps.compliance as ComplianceChecker).check(input);
              if (result.call) {
                await deps.ai.logCall({
                  task: "compliance",
                  model: result.call.model,
                  usage: result.call.usage,
                  costUsd: result.costUsd,
                  ...caller,
                });
              }
              return result;
            },
          }
        : undefined;
    const toPreview = async (config: AnySiteConfig) => {
      const token = site.previewToken ?? randomBytes(24).toString("base64url");
      const outDir = await buildSite(deps, site, workspace, config, "preview", {
        base: deps.previews.base(site.id, token),
        preview: !(await store.hasPaidPublish(site.id)),
      });
      await deps.previews.upload(site.id, token, outDir);
      await store.updateSite(site.id, {
        status: "awaiting_approval",
        statusMessage: null,
        previewToken: token,
        config,
        editsBuilt: site.draft,
        ...(start && !start.kept ? { freshDrawing: true } : {}),
      });
      await store.addEvent(site.id, "site_built", "Seu site está pronto para você conferir.");
    };

    // E64: the page the AI drew. Only when it cannot be kept does the catalog build the site.
    const start = drawingFor(site, direction);
    let dropped = site.config?.schemaVersion === "1.3" && Boolean(site.config.drawingDropped);
    if (start) {
      const result = await buildDrawn(deps, {
        site,
        direction,
        workspace,
        config: copy.config as SiteConfig13,
        form: form as SiteConfig13,
        start,
        rewrite: !last && start.kept !== undefined,
        notes: adminNotes,
        sameText,
        last: noMoreAttempts(job),
        ...(deps.compliance
          ? {
              compliance: async (config, form) =>
                (
                  await (deps.compliance as ComplianceChecker)
                    .check({ config, form })
                    .then(async (answer) => {
                      if (answer.call) {
                        await deps.ai.logCall({
                          task: "compliance",
                          model: answer.call.model,
                          usage: answer.call.usage,
                          costUsd: answer.costUsd,
                          ...caller,
                        });
                      }
                      return answer;
                    })
                ).findings,
            }
          : {}),
        rewriteCopy: async (config, notes) =>
          (await deps.ai.writeCopy(config, caller, { notes })).config as SiteConfig13,
      });
      const held = result.clientFix.length > 0;
      await store.saveReport(site.id, held ? "needsAttention" : "passed", {
        ...result.report,
        findings: result.findings,
        copySource: copy.source,
        dropped: result.config === null,
        clientFix: held,
      });
      if (result.config) {
        if (held) {
          const statusMessage = clientFixMessage(result.clientFix);
          await store.updateSite(site.id, {
            status: "needs_attention",
            statusMessage,
            config: result.config,
            ...(start.kept ? {} : { freshDrawing: true }),
          });
          await store.addEvent(site.id, "client_fix_needed", statusMessage);
          return;
        }
        await reportReserve(
          deps,
          site,
          site.config?.schemaVersion === "1.3" ? site.config.drawing : undefined,
          result.config.drawing,
        );
        await toPreview(result.config);
        return;
      }
      dropped = true;
      await store.addEvent(
        site.id,
        "drawing_dropped",
        "O visual que você escolheu não ficou bom no site inteiro. Montamos outro, com as mesmas cores e todo o seu conteúdo. Confira antes de publicar.",
      );
    } else if (!direction.drawing) dropped = false;
    const cascade = await runCascade({
      copyConfig: copy.config,
      form,
      seed: `${site.id}|${direction.round}`,
      log: deps.log,
      review: (config, { rewrite }) =>
        reviewSite({
          config,
          form,
          agent,
          compliance,
          log: deps.log,
          browser: deps.browserChecks,
          build: async (built) => ({
            distDir: await build(deps, workspace, built, `review-${reviewBuilds++}`),
          }),
          ...(rewrite
            ? {
                rewriteCopy: async (current: AnySiteConfig, findings: { message: string }[]) =>
                  (
                    await deps.ai.writeCopy(current, caller, {
                      notes: findings.map((finding) => finding.message),
                    })
                  ).config,
              }
            : {}),
        }),
    });
    const report = cascade.report;
    if (dropped && report.config.schemaVersion === "1.3") {
      report.config = { ...report.config, drawingDropped: true };
    }
    await store.saveReport(site.id, report.status, {
      reason: report.reason,
      rounds: report.rounds,
      findings: [
        ...report.findings,
        // E41: a note for the team, never a reason to hold the site.
        ...(copy.thin
          ? [
              {
                check: "few-facts",
                severity: "low" as const,
                where: "page",
                message: "Poucas informações do cliente: texto enxuto de propósito.",
              },
            ]
          : []),
      ],
      costUsd: cascade.costUsd + copy.costUsd,
      copySource: copy.source,
      // E41: whether the editor's second pass was used (applied, discarded, failed, off).
      copyEditor: copy.editor,
      // E46: whether the team may send a held site to the client as it is.
      releasable: report.releasable,
      // E56 PR 3: the cascade's steps, the agent's score and the sampling mark.
      cascade: { stage: cascade.stage, stages: cascade.stages },
      ...(report.agentScore !== undefined ? { agentScore: report.agentScore } : {}),
      // E56 PR 7: the critic's criteria and whether the final critic was asked.
      ...(report.criteria ? { criteria: report.criteria } : {}),
      escalated: report.escalated ?? false,
      sampled: cascade.sampled,
      // E64: stopped by the client's own answers, not by us.
      clientFix: cascade.clientFix.length > 0,
      complianceRan: report.complianceRan,
    });

    if (cascade.incident) {
      const mine = cascade.clientFix.length > 0;
      const statusMessage = mine ? clientFixMessage(cascade.clientFix) : INCIDENT_MESSAGE;
      await store.updateSite(site.id, {
        status: "needs_attention",
        statusMessage,
        config: report.config,
      });
      await store.addEvent(
        site.id,
        mine ? "client_fix_needed" : "review_needs_attention",
        statusMessage,
      );
      return;
    }

    await toPreview(report.config);
  } finally {
    await workspace.dispose();
  }
}

export async function runPublish(deps: PipelineDeps, job: Job): Promise<void> {
  const { store } = deps;
  const site = await store.loadSite(job.siteId);
  // E51: a live site is built again, without changing its status, when its main address changes
  // (the client's own domain became active, or the main address switched).
  const republish = job.payload.republish === true && ["live", "grace"].includes(site.status);
  if (site.status !== "publishing" && !republish) return;
  if (!(await store.hasPaidPublish(site.id))) {
    throw new FinalJobError("Publicação sem pagamento confirmado.");
  }
  if (!site.config || !site.subdomain)
    throw new FinalJobError("O site ainda não foi montado ou não tem endereço.");
  if (!deps.publisher) {
    await store.updateSite(site.id, {
      statusMessage: "Pagamento confirmado. O site entra no ar assim que a hospedagem for ligada.",
    });
    return;
  }
  const workspace = await prepareWorkspace(store, site.id, site.draft.content);
  try {
    // E51: the main address in the pages (canonical, Open Graph, structured data) is the
    // client's own domain when it is active and chosen as main; otherwise the BrotaSites one.
    const primary = await store.primaryDomain(site.id);
    let config: AnySiteConfig = {
      ...site.config,
      site: { ...site.config.site, subdomain: site.subdomain, customDomain: primary },
    };
    // E64: paid, so the inner pages of a drawn site are drawn now; the site goes up whole.
    if (config.schemaVersion === "1.3" && config.drawing) {
      const before = config.drawing;
      config = await finishDrawn(deps, site, workspace, config, noMoreAttempts(job));
      await store.updateSite(site.id, { config });
      await reportReserve(deps, site, before, config.drawing);
    }
    const outDir = await buildSite(deps, site, workspace, config, "live", { preview: false });
    await deps.publisher.deploy(site.subdomain, outDir);
    if (republish) {
      await store.updateSite(site.id, { config });
      return;
    }
    await store.updateSite(site.id, {
      status: "live",
      statusMessage: null,
      publishedAt: new Date(),
    });
    await store.addEvent(site.id, "published", "Seu site está no ar.");
  } finally {
    await workspace.dispose();
  }
}

/**
 * Runs one job. A failure puts it back in the queue ("retry"; the caller waits
 * retryDelaySeconds), and after the last attempt the site goes to needs_attention. The model's
 * answers are cached (packages/ai/src/cache.ts), so a new attempt pays only for what is missing.
 */
export async function runJob(
  deps: PipelineDeps,
  job: Job,
): Promise<"done" | "retry" | "wait" | "failed"> {
  const { store } = deps;
  try {
    if (job.kind === "directions") await runDirections(deps, job);
    else if (job.kind === "build") await runBuild(deps, job);
    else await runPublish(deps, job);
    await store.finishJob(job.id, "done");
    return "done";
  } catch (error) {
    // Not a failure: the job asks again every day until the account's ceiling opens (site-job.ts).
    if (error instanceof CeilingWait) {
      const message = aiCeilingWaitMessage(error.opensAt);
      await store.requeueJob(job.id, AI_CEILING_ERROR);
      await store.updateSite(job.siteId, { statusMessage: message });
      await store.addEvent(job.siteId, "ai_ceiling_wait", message);
      return "wait";
    }
    // E39: masked before it is logged or stored; the team reads it in the admin.
    const message = maskJobError(error, deps.secrets);
    deps.log?.(`Job ${job.id} (${job.kind}) failed on attempt ${job.attempts}: ${message}`);
    if (!(error instanceof FinalJobError) && retryDelaySeconds(job.attempts) !== null) {
      await store.requeueJob(job.id, message);
      return "retry";
    }
    await store.finishJob(job.id, "failed", message);
    const fix = error instanceof ClientFixError ? clientFixMessage([error.message]) : null;
    await store.updateSite(job.siteId, {
      status: "needs_attention",
      statusMessage: fix ?? ATTENTION_MESSAGE,
    });
    await store.addEvent(
      job.siteId,
      fix ? "client_fix_needed" : "job_failed",
      fix ?? "Algo deu errado do nosso lado. Nossa equipe já foi avisada.",
    );
    return "failed";
  }
}

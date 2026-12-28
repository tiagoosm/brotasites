import { readFileSync } from "node:fs";
import { join } from "node:path";
import { AiDirector, SimulatedModelClient, SpendingGuard } from "@brotasites/ai";
import { isClientFix } from "@brotasites/schema/job-error";
import { contrastIssues, siteConfig13Schema } from "@brotasites/schema/v1.3";
import { templatesRoot } from "@brotasites/templates";
import { describe, expect, it, vi } from "vitest";
import { BUILD_ENV, missingBuildEnv } from "../src/env.js";
import type { MemoryStore, PipelineDeps } from "../src/index.js";
import { RETRY_WAITS, retryDelaySeconds } from "../src/pipeline.js";
import { runNext, setup } from "./setup.js";

const LOGO_FIXTURE = "0b6f2a4e-5c1d-4e8a-9f3b-2d7c6a1e4b90.png";

describe("pipeline", { timeout: 240_000 }, () => {
  it("goes from the answers to 3 directions, a reviewed preview and the live site", async () => {
    const { store, siteId, deps, uploads, deployed } = setup();

    store.enqueue(siteId, "directions");
    expect(await runNext(deps, store)).toBe("done");
    let site = await store.loadSite(siteId);
    expect(site.status).toBe("awaiting_direction_choice");
    const directions = store.directions.filter((d) => d.siteId === siteId);
    expect(directions.map((d) => d.direction)).toEqual(["fiel-a-marca", "evolucao", "contraste"]);
    expect(directions[0]?.screenshots).toEqual([
      `${siteId}/0/fiel-a-marca-390.png`,
      `${siteId}/0/fiel-a-marca-1280.png`,
    ]);
    expect(store.renders.size).toBe(6);
    expect(
      (await store.registry.near("food", "santa rita do sapucai")).map((s) => s.siteId),
    ).toEqual([siteId]);

    // The client chooses (choose_direction in the database).
    await store.updateSite(siteId, { status: "building" });
    const record = store.sites.get(siteId);
    if (record) record.approvedDirection = directions[1]?.id ?? null;
    store.enqueue(siteId, "build");
    expect(await runNext(deps, store)).toBe("done");
    site = await store.loadSite(siteId);
    // E56 PR 3: REVIEW_POLICY "automatic" (the default): no person before the client.
    expect(site.status).toBe("awaiting_approval");
    expect(site.previewToken).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(store.registry.approved.has(siteId)).toBe(true);
    const config = siteConfig13Schema.parse(site.config);
    // E56 PR 5b: the stored config is 1.3 and keeps the client's menu, prices as typed.
    const menu = config.pages.find((page) => page.id === "cardapio");
    expect(menu?.enabled).toBe(true);
    expect(menu?.id === "cardapio" && menu.content.items[0]?.price).toBe("R$ 2,50");
    expect(config.design.identity?.personality).toBe(directions[1]?.identity.personality);
    expect(config.design.directionStatus).toBe("approved");
    expect(config.ai.modelId).toBe("simulated");
    expect(store.reports[0]?.status).toBe("passed");
    expect(uploads[0]?.html).toContain(`/${siteId}/${site.previewToken}/`);
    expect(uploads[0]?.html).toContain("Padaria do Zé");

    // Paid: the site goes live.
    await store.updateSite(siteId, { status: "publishing" });
    store.paid.add(siteId);
    store.enqueue(siteId, "publish");
    expect(await runNext(deps, store)).toBe("done");
    expect((await store.loadSite(siteId)).status).toBe("live");
    expect(deployed).toEqual(["padaria-do-ze"]);
    expect(store.events.map((e) => e.kind)).toEqual([
      "directions_ready",
      "site_built",
      "published",
    ]);
  });

  // E64: the server asks too, whatever wrote the draft.
  it("asks the client for a price left blank, before any AI call", async () => {
    const { store, siteId, deps } = setup((draft) => {
      const [first] = draft.content?.services ?? [];
      if (first) first.cost = null;
    });
    const draws = vi.spyOn(deps.ai, "generateDirections");
    store.enqueue(siteId, "directions");
    expect(await runNext(deps, store)).toBe("failed");
    const site = await store.loadSite(siteId);
    expect(site.status).toBe("needs_attention");
    expect(isClientFix(site.statusMessage)).toBe(true);
    expect(site.statusMessage).toContain("Sob consulta");
    expect(draws).not.toHaveBeenCalled();
  });

  // E57 PR 1: the chosen colors stay exact and the build records where each one is used.
  it("records brand.colorUsage when the approved palette holds the chosen colors", async () => {
    const { store, siteId, deps } = setup((draft) => {
      if (draft.brand) draft.brand.brandColors = ["#6B1E1E", "#111111", "#F2C230"];
    });
    store.enqueue(siteId, "directions");
    await runNext(deps, store);
    const directions = store.directions.filter((d) => d.siteId === siteId);
    expect(directions[0]?.identity.palette.primary).toBe("#6B1E1E");
    expect(directions[0]?.identity.palette.accent).toBe("#111111");
    await store.updateSite(siteId, { status: "building" });
    const record = store.sites.get(siteId);
    if (record) record.approvedDirection = directions[0]?.id ?? null;
    store.enqueue(siteId, "build");
    expect(await runNext(deps, store)).toBe("done");
    const config = siteConfig13Schema.parse((await store.loadSite(siteId)).config);
    expect(config.brand.colorUsage?.rule).toBeUndefined();
    expect(config.brand.colorUsage?.colors.map((color) => [color.hex, color.role])).toEqual([
      ["#6B1E1E", "primary"],
      ["#111111", "support"],
      ["#F2C230", "detail"],
    ]);
  });

  // E59 PR 2: the other two directions record their rule and build without a color finding.
  it.each([
    [1, "evolved"],
    [2, "contrast"],
  ] as const)("records the rule of direction %i (%s)", async (index, rule) => {
    const { store, siteId, deps } = setup((draft) => {
      if (draft.brand) draft.brand.brandColors = ["#6B1E1E", "#111111", "#F2C230"];
    });
    store.enqueue(siteId, "directions");
    await runNext(deps, store);
    const chosen = store.directions.filter((d) => d.siteId === siteId)[index];
    await store.updateSite(siteId, { status: "building" });
    const record = store.sites.get(siteId);
    if (record) record.approvedDirection = chosen?.id ?? null;
    store.enqueue(siteId, "build");
    expect(await runNext(deps, store)).toBe("done");
    const config = siteConfig13Schema.parse((await store.loadSite(siteId)).config);
    expect(config.brand.colorUsage?.rule).toBe(rule);
    expect(config.design.identity?.palette).toEqual(chosen?.identity.palette);
  });

  it("records no colorUsage for a direction drawn before E57 (hue moved)", async () => {
    const { store, siteId, deps } = setup();
    store.enqueue(siteId, "directions");
    await runNext(deps, store);
    const [chosen] = store.directions.filter((d) => d.siteId === siteId);
    if (chosen)
      chosen.identity = {
        ...chosen.identity,
        palette: { ...chosen.identity.palette, primary: "#2F6B3F" },
      };
    await store.updateSite(siteId, { status: "building" });
    const record = store.sites.get(siteId);
    if (record) record.approvedDirection = chosen?.id ?? null;
    store.enqueue(siteId, "build");
    expect(await runNext(deps, store)).toBe("done");
    const config = siteConfig13Schema.parse((await store.loadSite(siteId)).config);
    expect(config.brand.colorUsage).toBeUndefined();
  });

  it("records no colorUsage for an old direction that kept the colors but has no E57 marker", async () => {
    const { store, siteId, deps } = setup((draft) => {
      if (draft.brand) draft.brand.brandColors = ["#6B1E1E", "#111111", "#F2C230"];
    });
    store.enqueue(siteId, "directions");
    await runNext(deps, store);
    const [chosen] = store.directions.filter((d) => d.siteId === siteId);
    if (!chosen) throw new Error("no direction");
    // Before E57 "Fiel à marca" already kept the first colors exactly; only the marker tells.
    const { exactBrand: _drop, ...old } = chosen.features;
    chosen.features = old;
    await store.updateSite(siteId, { status: "building" });
    const record = store.sites.get(siteId);
    if (record) record.approvedDirection = chosen.id;
    store.enqueue(siteId, "build");
    expect(await runNext(deps, store)).toBe("done");
    const config = siteConfig13Schema.parse((await store.loadSite(siteId)).config);
    expect(config.brand.colorUsage).toBeUndefined();
  });

  it("draws no photo hero when every photo is in the gallery (E59)", async () => {
    const { store, siteId, deps } = setup((draft) => {
      if (!draft.content) throw new Error("no content");
      draft.content.photos = (draft.content.photos ?? []).map((photo) => ({
        ...photo,
        use: "galeria" as const,
      }));
      draft.content.photosPlaced = true;
    });
    const asked = vi.spyOn(deps.ai, "generateDirections");
    store.enqueue(siteId, "directions");
    expect(await runNext(deps, store)).toBe("done");
    expect(asked.mock.calls[0]?.[0].input).toMatchObject({ heroHasPhoto: false });
    expect(asked.mock.calls[0]?.[0].input.photos).not.toBe("none");
  });

  it("tells the engine which sections have content, so none without it leads the page (E63)", async () => {
    const { store, siteId, deps } = setup((draft) => {
      if (!draft.content) throw new Error("no content");
      draft.content.photos = [];
    });
    const asked = vi.spyOn(deps.ai, "generateDirections");
    store.enqueue(siteId, "directions");
    expect(await runNext(deps, store)).toBe("done");
    const drawn = asked.mock.calls[0]?.[0].input.drawnSections;
    expect(drawn).toContain("servicos");
    expect(drawn).not.toContain("galeria");
  });

  it("keeps item photos out of what the engine sees, and shows them in the site (E59)", async () => {
    const { store, siteId, deps } = setup((draft) => {
      const [first] = draft.content?.photos ?? [];
      if (!first || !draft.content) throw new Error("no photo");
      draft.content.photos = [];
      draft.content.services = [
        { name: "Pães artesanais", photo: { assetId: first.assetId, alt: "" } },
      ];
      itemId = first.assetId;
    });
    for (const id of store.assets.keys()) if (id !== itemId) store.assets.delete(id);
    const asked = vi.spyOn(deps.ai, "generateDirections");
    store.enqueue(siteId, "directions");
    expect(await runNext(deps, store)).toBe("done");
    const input = asked.mock.calls[0]?.[0].input;
    expect(input).toMatchObject({ photos: "none", photoEvidence: [] });
    expect(input).not.toHaveProperty("heroPhoto");
    const direction = store.directions.find((d) => d.siteId === siteId);
    const chosen = store.sites.get(siteId);
    if (chosen) chosen.approvedDirection = direction?.id ?? null;
    await store.updateSite(siteId, { status: "building" });
    store.enqueue(siteId, "build");
    expect(await runNext(deps, store)).toBe("done");
    expect(JSON.stringify((await store.loadSite(siteId)).config)).toContain(itemId);
  });
  let itemId = "";

  // E57 PR 2: the smart logo, for directions drawn from now on only.
  function withLogo(setupResult: ReturnType<typeof setup>) {
    const { store, siteId } = setupResult;
    const id = LOGO_FIXTURE.replace(/\.png$/, "");
    store.assets.set(id, {
      record: { id, bucket: "site-uploads", storagePath: `owner/${siteId}/logo.png`, kind: "logo" },
      data: readFileSync(join(templatesRoot, "e2e/fixture-v12/assets", LOGO_FIXTURE)),
    });
    const record = store.sites.get(siteId);
    if (record?.draft.brand) record.draft.brand.logoAsset = id;
    return setupResult;
  }

  it("marks new directions and stores the logo header at build", async () => {
    const { store, siteId, deps } = withLogo(setup());
    const asked = vi.spyOn(deps.ai, "logoStyle");
    store.enqueue(siteId, "directions");
    await runNext(deps, store);
    expect(asked).toHaveBeenCalledTimes(1);
    const directions = store.directions.filter((d) => d.siteId === siteId);
    for (const direction of directions) expect(direction.features.smartLogo).toBe(true);
    await store.updateSite(siteId, { status: "building" });
    const record = store.sites.get(siteId);
    if (record) record.approvedDirection = directions[0]?.id ?? null;
    store.enqueue(siteId, "build");
    expect(await runNext(deps, store)).toBe("done");
    const config = siteConfig13Schema.parse((await store.loadSite(siteId)).config);
    expect(config.design.identity?.markStyle).toBe("logo");
    expect(config.brand.logo?.header.background).toMatch(/^#[0-9A-F]{6}$/);
    // The simulated logo_style answers below the bar: nothing applied, nothing stored.
    expect(config.brand.fontMatch).toBeUndefined();
  });

  it("stores no logo header for a direction drawn before the smart logo", async () => {
    const { store, siteId, deps } = withLogo(setup());
    store.enqueue(siteId, "directions");
    await runNext(deps, store);
    const [chosen] = store.directions.filter((d) => d.siteId === siteId);
    if (!chosen) throw new Error("no direction");
    const { smartLogo: _drop, ...old } = chosen.features;
    chosen.features = old;
    await store.updateSite(siteId, { status: "building" });
    const record = store.sites.get(siteId);
    if (record) record.approvedDirection = chosen.id;
    store.enqueue(siteId, "build");
    expect(await runNext(deps, store)).toBe("done");
    const config = siteConfig13Schema.parse((await store.loadSite(siteId)).config);
    expect(config.brand.logo).toBeUndefined();
  });

  it("builds the name hero for new directions and keeps the old hero for older ones", async () => {
    const { store, siteId, deps } = setup();
    store.enqueue(siteId, "directions");
    await runNext(deps, store);
    const [chosen] = store.directions.filter((d) => d.siteId === siteId);
    if (!chosen) throw new Error("no direction");
    expect(chosen.features.nameHero).toBe(true);
    const build = async () => {
      await store.updateSite(siteId, { status: "building" });
      const record = store.sites.get(siteId);
      if (record) record.approvedDirection = chosen.id;
      store.enqueue(siteId, "build");
      expect(await runNext(deps, store)).toBe("done");
      return siteConfig13Schema.parse((await store.loadSite(siteId)).config);
    };
    const named = await build();
    expect(named.design.heroText).toBe("name");
    const hero = named.sections.find((section) => section.id === "hero");
    expect(hero?.content).toMatchObject({ title: named.business.name });
    // E60: the same for the titles that shrink to keep every word whole.
    expect(named.design.titles).toBe("fit");
    const { nameHero: _drop, fitTitles: _titles, ...old } = chosen.features;
    chosen.features = old;
    const older = await build();
    expect(older.design.heroText).toBe("compact");
    expect(older.design.titles).toBeUndefined();
  });

  it("asks nothing about the logo when the client sent none", async () => {
    const { store, siteId, deps } = setup();
    const asked = vi.spyOn(deps.ai, "logoStyle");
    store.enqueue(siteId, "directions");
    await runNext(deps, store);
    expect(asked).not.toHaveBeenCalled();
  });

  it("repairs a client's pale primary around it instead of darkening it", async () => {
    const { store, siteId, deps } = setup((draft) => {
      if (draft.brand) draft.brand.brandColors = ["#6B1E1E", "#111111"];
      // White button text on this pale yellow breaks AA, so the build repairs the palette.
      draft.colorOverrides = { primary: "#FFF4A0" };
    });
    store.enqueue(siteId, "directions");
    await runNext(deps, store);
    const [chosen] = store.directions.filter((d) => d.siteId === siteId);
    if (!chosen) throw new Error("no direction");
    chosen.identity = {
      ...chosen.identity,
      palette: {
        background: "#FFFFFF",
        surface: "#F4F4F4",
        text: "#111111",
        textMuted: "#4A4A4A",
        primary: "#6B1E1E",
        onPrimary: "#FFFFFF",
        accent: "#111111",
      },
    };
    await store.updateSite(siteId, { status: "building" });
    const record = store.sites.get(siteId);
    if (record) record.approvedDirection = chosen.id;
    store.enqueue(siteId, "build");
    expect(await runNext(deps, store)).toBe("done");
    const config = siteConfig13Schema.parse((await store.loadSite(siteId)).config);
    expect(config.brand.colorUsage).toBeDefined();
    const palette = { ...config.design.identity?.palette, ...config.design.overrides.colors };
    expect(palette.primary).toBe("#FFF4A0");
    expect(contrastIssues(palette as Parameters<typeof contrastIssues>[0])).toEqual([]);
  });

  it("keeps colors changed after approval, with AA contrast", async () => {
    const { store, siteId, deps } = setup((draft) => {
      // A light primary that would make white button text unreadable.
      draft.colorOverrides = { primary: "#F2E8D5" };
    });
    store.enqueue(siteId, "directions");
    await runNext(deps, store);
    const [chosen] = store.directions.filter((d) => d.siteId === siteId);
    await store.updateSite(siteId, { status: "building" });
    const record = store.sites.get(siteId);
    if (record) record.approvedDirection = chosen?.id ?? null;
    store.enqueue(siteId, "build");
    expect(await runNext(deps, store)).toBe("done");
    const config = siteConfig13Schema.parse((await store.loadSite(siteId)).config);
    const identity = config.design.identity;
    expect(identity?.palette).toEqual(chosen?.identity.palette);
    expect(config.design.overrides.colors).toBeDefined();
    if (identity) {
      expect(contrastIssues({ ...identity.palette, ...config.design.overrides.colors })).toEqual(
        [],
      );
    }
  });

  it("keeps each composition's key and carries the admin's change request to the copy step", async () => {
    const { store, siteId, deps } = setup();
    store.enqueue(siteId, "directions");
    await runNext(deps, store);
    const directions = store.directions.filter((d) => d.siteId === siteId);
    expect(directions.every((d) => /^[0-9a-f]{16}$/.test(d.compositionKey ?? ""))).toBe(true);

    const notes: string[][] = [];
    const writeCopy = deps.ai.writeCopy.bind(deps.ai);
    deps.ai.writeCopy = (config, caller, options) => {
      notes.push(options?.notes ?? []);
      return writeCopy(config, caller, options);
    };
    await store.updateSite(siteId, { status: "building" });
    const record = store.sites.get(siteId);
    if (record) record.approvedDirection = directions[0]?.id ?? null;
    store.enqueue(siteId, "build", { rebuild: true, adminNotes: ["O título repete o nome."] });
    expect(await runNext(deps, store)).toBe("done");
    expect(notes[0]).toEqual(["O título repete o nome."]);
  });

  // E46: the production run of 16/11 used every review round and the agent kept finding
  // something; its opinions must not stop the site before the person who reviews it anyway.
  const stubbornAgent = (): PipelineDeps["agent"] => ({
    review: async () => ({
      findings: [
        {
          check: "agent:fit",
          severity: "high",
          where: "hero",
          message: "O tom do título não combina.",
          fix: { type: "rewrite-copy" },
        },
      ],
      costUsd: 0.05,
      source: "model",
    }),
  });

  /** A measured problem no composition fixes (whole page, no fix). */
  const stuck = {
    check: "page-weight",
    severity: "high" as const,
    where: "page" as const,
    message: "A página passou do limite de peso.",
  };

  async function buildChosen(deps: PipelineDeps, store: MemoryStore, siteId: string) {
    store.enqueue(siteId, "directions");
    expect(await runNext(deps, store)).toBe("done");
    const [chosen] = store.directions.filter((d) => d.siteId === siteId);
    await store.updateSite(siteId, { status: "building" });
    const record = store.sites.get(siteId);
    if (record) record.approvedDirection = chosen?.id ?? null;
    store.enqueue(siteId, "build");
    return runNext(deps, store);
  }

  it("logs each critic call under its own task and keeps the criteria (E56 PR 7)", async () => {
    const { store, siteId, deps } = setup();
    deps.ai = new AiDirector({
      model: new SimulatedModelClient(),
      registry: store.registry,
      cache: store.cache,
      guard: new SpendingGuard(store.usage),
    });
    const usage = { inputTokens: 10, outputTokens: 5, cacheWriteTokens: 0, cacheReadTokens: 0 };
    const criteria = { hierarchy: 80, rhythm: 80, legibility: 80, briefFit: 80, imageUse: 80 };
    deps.agent = {
      review: async () => ({
        findings: [],
        costUsd: 0.03,
        source: "model",
        score: 80,
        criteria,
        escalated: true,
        calls: [
          { task: "critic_first", model: "claude-haiku-5-5", usage, costUsd: 0.001 },
          { task: "critic_first", model: "claude-haiku-5-5", usage, costUsd: 0.001 },
          { task: "critic_final", model: "claude-opus-5-5", usage, costUsd: 0.028 },
        ],
      }),
    };
    expect(await buildChosen(deps, store, siteId)).toBe("done");
    const critic = store.usage.calls.filter((call) => call.task.startsWith("critic"));
    expect(critic.map((call) => [call.task, call.model])).toEqual([
      ["critic_first", "claude-haiku-5-5"],
      ["critic_first", "claude-haiku-5-5"],
      ["critic_final", "claude-opus-5-5"],
    ]);
    expect(store.reports[0]?.report).toMatchObject({ criteria, escalated: true });
  });

  it("uses the simulated critic once the account's AI ceiling is reached (E56 PR 7)", async () => {
    const { store, siteId, deps } = setup();
    deps.ai = new AiDirector({
      model: new SimulatedModelClient(),
      registry: store.registry,
      cache: store.cache,
      guard: new SpendingGuard(store.usage),
    });
    const usage = { inputTokens: 1, outputTokens: 1, cacheWriteTokens: 0, cacheReadTokens: 0 };
    await deps.ai.recordCall(20, {
      task: "directions",
      model: "claude-opus-5-5",
      usage,
      costUsd: 20,
      siteId,
      accountId: "owner-1",
    });
    let modelAsked = 0;
    deps.agent = {
      review: async () => {
        modelAsked++;
        return { findings: [], costUsd: 0.03, source: "model", score: 90 };
      },
    };
    expect(await buildChosen(deps, store, siteId)).toBe("done");
    expect(modelAsked).toBe(0);
    expect(store.usage.calls.filter((call) => call.task.startsWith("critic"))).toEqual([]);
    expect(store.reports[0]?.report).toMatchObject({ criteria: expect.any(Object) });
  });

  it("an agent that repeats a high note never holds the site: it reaches the client, sampled (E56 PR 3)", async () => {
    const { store, siteId, deps, uploads } = setup();
    deps.agent = stubbornAgent();
    expect(await buildChosen(deps, store, siteId)).toBe("done");
    const site = await store.loadSite(siteId);
    expect(site.status).toBe("awaiting_approval");
    expect(uploads).toHaveLength(1);
    expect(store.reports[0]?.status).toBe("changesNeeded");
    expect(store.reports[0]?.report).toMatchObject({ sampled: true });
    expect(store.events.at(-1)?.kind).toBe("site_built");
  });

  it("a high-risk category goes to the client without a person", async () => {
    const change = (draft: Parameters<NonNullable<Parameters<typeof setup>[0]>>[0]) => {
      if (draft.business) {
        draft.business.name = "Clínica Pele Viva";
        draft.business.category = "dermatologia";
        draft.business.description = "Consultório de dermatologia no centro, com hora marcada.";
      }
      if (draft.content) draft.content.services = [{ name: "Consulta dermatológica" }];
      if (draft.contact) draft.contact.registration = { council: "CRM-MG", number: "123456" };
    };
    const automatic = setup(change);
    expect(await buildChosen(automatic.deps, automatic.store, automatic.siteId)).toBe("done");
    const site = await automatic.store.loadSite(automatic.siteId);
    expect(site.status).toBe("awaiting_approval");
    expect(automatic.uploads[0]?.html).toContain("CRM-MG");
  });

  it("a problem in the client's own answers goes to the client, not to the team (E64)", async () => {
    const { store, siteId, deps, uploads } = setup((draft) => {
      if (draft.business) {
        draft.business.name = "Clínica Movimento";
        draft.business.category = "fisioterapia";
        draft.business.description = "Fisioterapia com hora marcada.";
      }
      if (draft.content) {
        draft.content.services = [{ name: "Coluna", description: "Resultado garantido." }];
      }
      if (draft.contact) draft.contact.registration = { council: "CREFITO-4", number: "123456-F" };
    });
    expect(await buildChosen(deps, store, siteId)).toBe("done");
    const site = await store.loadSite(siteId);
    expect(site.status).toBe("needs_attention");
    expect(isClientFix(site.statusMessage)).toBe(true);
    expect(site.statusMessage).toContain("resultado garantido");
    expect(uploads).toHaveLength(0);
    expect(store.events.at(-1)?.kind).toBe("client_fix_needed");
    expect(store.reports[0]?.report).toMatchObject({ clientFix: true, releasable: false });
  });

  it("a measured problem that survives the cascade becomes an incident: 'estamos finalizando' (E56 PR 3)", async () => {
    const { store, siteId, deps, uploads } = setup();
    deps.browserChecks = async () => ({ findings: [stuck], screenshots: [], metrics: [] });
    expect(await buildChosen(deps, store, siteId)).toBe("done");
    const site = await store.loadSite(siteId);
    expect(site.status).toBe("needs_attention");
    expect(site.statusMessage).toMatch(/Estamos finalizando o seu site/);
    expect(uploads).toHaveLength(0);
    expect(store.reports[0]?.report).toMatchObject({
      cascade: { stage: 4, stages: [{ stage: 1 }, { stage: 2 }, { stage: 3 }] },
    });
  });

  it("the team releases a site the review held: the preview, no new copy nor review (E46)", async () => {
    const { store, siteId, deps, uploads } = setup();
    deps.browserChecks = async () => ({ findings: [stuck], screenshots: [], metrics: [] });
    expect(await buildChosen(deps, store, siteId)).toBe("done");
    expect((await store.loadSite(siteId)).status).toBe("needs_attention");
    const held = (await store.loadSite(siteId)).config;
    expect(store.reports[0]?.report).toMatchObject({ releasable: true });

    let copyCalls = 0;
    const writeCopy = deps.ai.writeCopy.bind(deps.ai);
    deps.ai.writeCopy = (...args) => {
      copyCalls++;
      return writeCopy(...args);
    };
    let reviews = 0;
    deps.agent = {
      review: async () => {
        reviews += 1;
        return { findings: [], costUsd: 0, source: "simulated" };
      },
    };
    await store.updateSite(siteId, { status: "building" });
    store.enqueue(siteId, "build", { release: true, releasedBy: "admin-1" });
    expect(await runNext(deps, store)).toBe("done");
    const site = await store.loadSite(siteId);
    // Padaria has standard review: straight to the client.
    expect(site.status).toBe("awaiting_approval");
    expect(site.config).toEqual(held);
    expect(uploads).toHaveLength(1);
    expect(uploads[0]?.html).toContain(`/${siteId}/${site.previewToken}/`);
    expect(copyCalls).toBe(0);
    expect(reviews).toBe(0);
    expect(store.reports).toHaveLength(1);
  });

  it("stops the build at once when a variable is missing, and names only the names (E46)", async () => {
    const { store, siteId, deps } = setup();
    store.enqueue(siteId, "directions");
    await runNext(deps, store);
    const [chosen] = store.directions.filter((d) => d.siteId === siteId);
    await store.updateSite(siteId, { status: "building" });
    const record = store.sites.get(siteId);
    if (record) record.approvedDirection = chosen?.id ?? null;
    const job = store.enqueue(siteId, "build");
    const missing = missingBuildEnv({
      AI_MODE: "live",
      ANTHROPIC_API_KEY: "value-of-the-key",
      AI_MODEL_ID: "claude-opus-5-5",
      NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co",
      SUPABASE_SECRET_KEY: "value",
      CLOUDFLARE_ACCOUNT_ID: "acc",
      R2_ACCESS_KEY_ID: "a",
      R2_SECRET_ACCESS_KEY: "b",
    });
    expect(missing).toEqual(["CLOUDFLARE_KV_NAMESPACE_ID", "CLOUDFLARE_KV_API_TOKEN"]);
    const broken: PipelineDeps = { ...deps, missingEnv: missing };
    expect(await runNext(broken, store)).toBe("failed");
    const stored = store.jobs.find((item) => item.id === job.id)?.error ?? "";
    expect(stored).toContain("CLOUDFLARE_KV_NAMESPACE_ID, CLOUDFLARE_KV_API_TOKEN");
    expect(stored).not.toContain("value-of-the-key");
  });

  it("checks the variables only with the real AI (E46)", () => {
    expect(missingBuildEnv({})).toEqual([]);
    expect(missingBuildEnv({ AI_MODE: "live" })).toEqual([
      "NEXT_PUBLIC_SUPABASE_URL",
      ...BUILD_ENV,
    ]);
  });

  it("builds the live site again for its own domain, without changing its status (E51)", async () => {
    const { store, siteId, deps, deployed, deployedHtml } = setup();
    store.enqueue(siteId, "directions");
    await runNext(deps, store);
    const [chosen] = store.directions.filter((d) => d.siteId === siteId);
    await store.updateSite(siteId, { status: "building" });
    const record = store.sites.get(siteId);
    if (record) record.approvedDirection = chosen?.id ?? null;
    store.enqueue(siteId, "build");
    await runNext(deps, store);
    await store.updateSite(siteId, { status: "publishing" });
    store.paid.add(siteId);
    store.enqueue(siteId, "publish");
    expect(await runNext(deps, store)).toBe("done");
    expect(deployedHtml[0]).toContain('rel="canonical" href="https://padaria-do-ze.');

    // The domain became active and is the main address: the same site, built for it.
    store.domains.set(siteId, "padariadoze.com.br");
    store.enqueue(siteId, "publish", { republish: true });
    expect(await runNext(deps, store)).toBe("done");
    expect(deployed).toEqual(["padaria-do-ze", "padaria-do-ze"]);
    expect(deployedHtml[1]).toContain('rel="canonical" href="https://padariadoze.com.br/"');
    expect(deployedHtml[1]).toContain('property="og:url" content="https://padariadoze.com.br/"');
    const site = await store.loadSite(siteId);
    expect(site.status).toBe("live");
    expect(site.config?.site.customDomain).toBe("padariadoze.com.br");
    // A republish of a site that is not live does nothing.
    await store.updateSite(siteId, { status: "suspended" });
    store.enqueue(siteId, "publish", { republish: true });
    expect(await runNext(deps, store)).toBe("done");
    expect(deployed).toHaveLength(2);
  });

  it("tries a failed job five times with growing waits (E64)", async () => {
    const { store, siteId, deps } = setup();
    deps.build = async () => ({ ok: false, log: "network down" }) as never;
    store.enqueue(siteId, "directions");
    for (const _wait of RETRY_WAITS) expect(await runNext(deps, store)).toBe("retry");
    expect((await store.loadSite(siteId)).status).toBe("generating_directions");
    expect(await runNext(deps, store)).toBe("failed");
    expect((await store.loadSite(siteId)).status).toBe("needs_attention");
    expect([1, 2, 3, 4, 5].map(retryDelaySeconds)).toEqual([30, 120, 600, 1800, null]);
  });

  it("fails at once when another attempt cannot help: a publication with no payment (E64)", async () => {
    const { store, siteId, deps } = setup();
    await store.updateSite(siteId, { status: "publishing" });
    store.enqueue(siteId, "publish");
    expect(await runNext(deps, store)).toBe("failed");
    const site = await store.loadSite(siteId);
    expect(site.status).toBe("needs_attention");
    expect(store.events.at(-1)?.kind).toBe("job_failed");
  });

  it("a redo keeps away from the earlier round and follows the client's chips (E41)", async () => {
    const { store, siteId, deps } = setup();
    store.enqueue(siteId, "directions");
    expect(await runNext(deps, store)).toBe("done");
    const first = store.directions.filter((d) => d.siteId === siteId && d.round === 0);

    // request_directions moves to the next round; the platform adds the chips to the payload.
    await store.updateSite(siteId, { status: "generating_directions" });
    const record = store.sites.get(siteId);
    if (record) record.round = 1;
    store.enqueue(siteId, "directions", { round: 1, feedback: { reasons: ["fonts"] } });
    expect(await runNext(deps, store)).toBe("done");
    const second = store.directions.filter((d) => d.siteId === siteId && d.round === 1);
    expect(second).toHaveLength(3);
    const usedFonts = new Set(first.map((d) => d.identity.fontPair));
    expect(second.some((d) => !usedFonts.has(d.identity.fontPair))).toBe(true);
    const before = new Set(first.map((d) => d.identity.personality));
    expect(second.filter((d) => !before.has(d.identity.personality)).length).toBeGreaterThanOrEqual(
      2,
    );
  });

  it("stores the error masked: no secret of the environment nor key-shaped text (E39)", async () => {
    const { store, siteId, deps } = setup();
    await store.updateSite(siteId, { status: "generating_directions" });
    const job = store.enqueue(siteId, "directions");
    // The AI fails with a message that carries a secret and a key-shaped value.
    const ai = Object.create(deps.ai) as PipelineDeps["ai"];
    ai.generateDirections = async () => {
      throw new Error("auth with value-of-a-secret-123 and sk-ant-api03-abcdef123456 failed");
    };
    const leaky: PipelineDeps = { ...deps, secrets: ["value-of-a-secret-123"], ai };
    for (const _wait of RETRY_WAITS) expect(await runNext(leaky, store)).toBe("retry");
    expect(await runNext(leaky, store)).toBe("failed");
    const stored = store.jobs.find((item) => item.id === job.id)?.error ?? "";
    expect(stored).toContain("auth with [oculto] and sk-[oculto] failed");
    expect(stored).not.toContain("value-of-a-secret-123");
    expect(stored).not.toContain("abcdef123456");
  });

  it("records the Trigger.dev run of a job (E39)", async () => {
    const { store, siteId } = setup();
    const job = store.enqueue(siteId, "build", { direction: "d1" });
    await store.recordRun(job.id, "run_abc123def");
    expect(store.jobs.find((item) => item.id === job.id)?.payload).toEqual({
      direction: "d1",
      triggerRunId: "run_abc123def",
    });
  });

  it("refuses a photo that is not an image and goes on without it", async () => {
    const { store, siteId, deps } = setup();
    const [first] = store.assets.values();
    if (first) first.data = new TextEncoder().encode("<svg onload=alert(1)>");
    store.enqueue(siteId, "directions");
    expect(await runNext(deps, store)).toBe("done");
    expect(store.events.find((e) => e.kind === "photo_warning")?.message).toMatch(/não é uma foto/);
  });

  it("skips a job whose site moved on", async () => {
    const { store, siteId, deps } = setup();
    await store.updateSite(siteId, { status: "live" });
    store.enqueue(siteId, "build");
    expect(await runNext(deps, store)).toBe("done");
    expect(store.reports).toHaveLength(0);
  });
});

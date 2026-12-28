import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type SiteConfig13, sectionsOf, siteConfig13Schema } from "@brotasites/schema/v1.3";
import { chromium } from "@playwright/test";
import { afterAll, describe, expect, it } from "vitest";
import { FakeSession } from "../freeform-fake.js";
import { runNext, setup } from "../setup.js";

// E64: a site from the form to the internet with the drawing engine, in a real Chromium and a
// real build, with a model that costs nothing.

type Setup = Parameters<typeof setup>[0];
const root = mkdtempSync(join(tmpdir(), "drawn-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));
let folders = 0;

/** Enough on the menu for a page of its own. */
const menu: Setup = (draft) => {
  draft.content = {
    ...draft.content,
    catalog: {
      cardapio: [
        { name: "Pão de queijo", price: "R$ 2,50" },
        ...Array.from({ length: 11 }, (_, at) => ({ name: `Bolo número ${at + 1}` })),
      ],
    },
  };
};

function site(behavior: ConstructorParameters<typeof FakeSession>[1] = {}) {
  const base = setup(menu);
  const { deps, siteId, store } = base;
  const sessions: FakeSession[] = [];
  const state = { dir: "" };
  const keep = (dir: string) => {
    state.dir = join(root, String(folders++));
    cpSync(dir, state.dir, { recursive: true });
  };
  deps.engine = "drawn";
  deps.drawing = {
    draw: { modelId: "claude-opus-5-6", effort: "medium" },
    help: { modelId: "claude-sonnet-5-6", effort: "medium" },
    open: (options) => {
      const session = new FakeSession(options, behavior);
      sessions.push(session);
      return session;
    },
    browser: () => chromium.launch({ executablePath: process.env.PW_CHROMIUM }),
  };
  deps.previews.upload = async (_id, _token, dir) => keep(dir);
  deps.publisher = { deploy: async (_subdomain, dir) => keep(dir) };
  const record = () => {
    const found = store.sites.get(siteId);
    if (!found) throw new Error("no site");
    return found;
  };
  return {
    ...base,
    sessions,
    record,
    prompts: () => sessions.flatMap((session) => session.prompts),
    // Without the cuts a moving title has around its words.
    page: (path = "") =>
      readFileSync(join(state.dir, path, "index.html"), "utf8").replace(/<\/?span[^>]*>/g, ""),
    css: () => readFileSync(join(state.dir, "site.css"), "utf8"),
    has: (path: string) => existsSync(join(state.dir, path)),
    config: () => siteConfig13Schema.parse(record().config) as SiteConfig13,
    directions: async () => {
      store.enqueue(siteId, "directions");
      return runNext(deps, store);
    },
    build: async (id = "fiel-a-marca", payload: Record<string, unknown> = {}) => {
      record().approvedDirection =
        store.directions.findLast((item) => item.direction === id)?.id ?? null;
      record().status = "building";
      store.enqueue(siteId, "build", payload);
      return runNext(deps, store);
    },
    publish: async () => {
      store.paid.add(siteId);
      record().status = "publishing";
      store.enqueue(siteId, "publish");
      return runNext(deps, store);
    },
  };
}

// The heaviest one builds two sites with every repair round: 2 minutes here, over 5 on the CI runner.
describe.concurrent("a drawn site", { timeout: 600_000 }, () => {
  it("goes from the samples to the internet", async () => {
    const one = site();
    expect(await one.directions()).toBe("done");
    expect(one.store.directions.map((item) => Boolean(item.drawing))).toEqual([true, true, true]);
    expect(one.store.directions[0]?.identity.palette.background).toBe("#FFFDF9");

    expect(await one.build()).toBe("done");
    expect(one.record().status).toBe("awaiting_approval");
    expect(one.config().drawing?.pages).toEqual({});
    const preview = one.page();
    expect(preview).toContain("Do nosso jeito, todo dia");
    expect(preview).toContain("Prévia");
    expect(preview).not.toContain("wa.me");
    expect(preview).not.toMatch(/(src|href)="[^"]*_astro/);
    expect(one.page("cardapio")).toContain("pronta");

    const asked = one.prompts().length;
    expect(await one.publish()).toBe("done");
    expect(one.record().status).toBe("live");
    const live = one.page();
    expect(live).not.toContain("Prévia");
    expect(live).toContain("wa.me/5535999990000");
    expect(live).toContain('rel="canonical"');
    expect(live).toContain("application/ld+json");
    expect(live).toMatch(/srcset="\/images\//);
    expect(one.page("cardapio")).toContain("Pão de queijo");
    expect(one.has("sitemap.xml")).toBe(true);
    expect(one.prompts().length).toBeGreaterThan(asked);
    expect(Object.keys(one.config().drawing?.pages ?? {})).toEqual(["cardapio"]);
  });

  it("keeps every kind of edit working after it was built", async () => {
    const one = site();
    await one.directions();
    await one.build();
    const asked = one.prompts().length;
    const { draft } = one.record();
    one.record().draft = {
      ...draft,
      sections: [...sectionsOf(draft), "faq"],
      business: { ...draft.business, name: "Padaria da Ana" },
      content: {
        ...draft.content,
        services: [{ name: "Pão na chapa", price: "R$ 8,00" }],
        photos: draft.content?.photos?.slice(0, 1),
        faq: [{ question: "Tem estacionamento?", answer: "Sim, na frente." }],
        catalog: {},
      },
      contact: {
        ...draft.contact,
        whatsapp: "5535988887777",
        openingHours: {
          mode: "schedule",
          rules: [{ days: ["sat"], intervals: [{ open: "08:00", close: "12:00" }] }],
        },
      },
      colorOverrides: { primary: "#1D4E89" },
      edits: { pending: ["textos"], texts: { "drawing.texts.opening": "Feito por mim" } },
    } as typeof draft;
    expect(await one.build("fiel-a-marca", { rebuild: true })).toBe("done");
    expect(one.record().status).toBe("awaiting_approval");
    const page = one.page();
    for (const text of ["Padaria da Ana", "Pão na chapa", "R$ 8,00", "Feito por mim"])
      expect(page).toContain(text);
    for (const text of ["Tem estacionamento?", "08:00 às 12:00"]) expect(page).toContain(text);
    expect(page).not.toContain("Padaria do Zé");
    expect(page).not.toContain("Pães artesanais");
    expect(one.css()).toContain("#1D4E89");
    expect(one.config().ai.userEditedFields).toContain("drawing.texts.opening");
    // The approved page is not drawn again.
    expect(one.prompts().length).toBe(asked);
    expect(one.config().drawing?.main).toContain('id="servicos"');
    await one.publish();
    expect(one.page()).toContain("wa.me/5535988887777");
  });

  it("puts the catalog's direction in the place of a sample that does not hold", async () => {
    const one = site({ broken: "evolucao", stubborn: true });
    expect(await one.directions()).toBe("done");
    const drawn = Object.fromEntries(
      one.store.directions.map((item) => [item.direction, Boolean(item.drawing)]),
    );
    expect(drawn).toEqual({ "fiel-a-marca": true, evolucao: false, contraste: true });
  });

  it("falls back to the catalog, and says so, when the chosen sample itself does not hold", async () => {
    const one = site({ stubborn: true });
    await one.directions();
    const chosen = one.store.directions[0]?.drawing;
    if (!chosen) throw new Error("no sample");
    chosen.css += "\n.call{white-space:nowrap;width:140vw}";
    expect(await one.build()).toBe("done");
    expect(one.record().status).toBe("awaiting_approval");
    expect(one.config().drawing).toBeUndefined();
    expect(one.config().drawingDropped).toBe(true);
    expect(one.store.events.filter((event) => event.kind === "drawing_dropped")).toHaveLength(1);
    // The next change keeps the site the client has seen since.
    expect(await one.build("fiel-a-marca", { rebuild: true })).toBe("done");
    expect(one.config().drawingDropped).toBe(true);
    expect(one.store.events.filter((event) => event.kind === "drawing_dropped")).toHaveLength(1);
  });

  it("does not put a sentence typed for another drawing on a new one", async () => {
    const one = site();
    await one.directions();
    one.record().draft.edits = { texts: { "drawing.texts.opening": "Frase da outra" } };
    await one.build();
    expect(one.page()).not.toContain("Frase da outra");
    expect(one.record().draft.edits?.texts).toEqual({});
  });

  it("waits for a model that does not answer, and at the end goes on without it", async () => {
    let down = true;
    const one = site({ down: () => down });
    expect(await one.directions()).toBe("retry");
    for (let attempt = 0; attempt < 3; attempt++)
      expect(await runNext(one.deps, one.store)).toBe("retry");
    expect(await runNext(one.deps, one.store)).toBe("done");
    expect(one.store.directions.every((item) => !item.drawing)).toBe(true);

    down = false;
    const two = site({ down: () => down });
    await two.directions();
    await two.build();
    down = true;
    expect(await two.publish()).toBe("retry");
    for (let attempt = 0; attempt < 3; attempt++) await runNext(two.deps, two.store);
    expect(await runNext(two.deps, two.store)).toBe("done");
    expect(two.record().status).toBe("live");
    expect(two.page("cardapio")).toContain("Pão de queijo");
    expect(two.config().drawing?.reserve).toEqual(["cardapio"]);
    expect(two.store.events.some((event) => event.kind === "page_reserve")).toBe(true);
  });

  it("waits when the account's AI ceiling is reached, and only before the payment", async () => {
    const one = site();
    const closed = { open: false, opensAt: new Date("2027-01-10T15:00:00Z") };
    one.deps.ai.balance = async () => closed;
    expect(await one.directions()).toBe("wait");
    expect(one.record().statusMessage).toMatch(/^Você usou todo o limite .* Ele volta em 11\/01\./);
    one.deps.ai.balance = async () => ({ open: true, opensAt: null });
    expect(await runNext(one.deps, one.store)).toBe("done");
    await one.build();
    one.deps.ai.balance = async () => closed;
    expect(await one.publish()).toBe("done");
    expect(one.record().status).toBe("live");
  });
});

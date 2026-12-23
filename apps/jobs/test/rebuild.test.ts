import { type SiteConfig13, siteConfig13Schema } from "@brotasites/schema/v1.3";
import { describe, expect, it } from "vitest";
import type { MemoryStore, PipelineDeps } from "../src/index.js";
import { runNext, setup } from "./setup.js";

// E59 PR 5: a change of the client's data builds the site again without calling the AI.

async function live() {
  const site = setup();
  const { store, siteId, deps } = site;
  store.enqueue(siteId, "directions");
  await runNext(deps, store);
  const record = store.sites.get(siteId);
  if (!record) throw new Error("no site");
  record.approvedDirection = store.directions[0]?.id ?? null;
  record.status = "building";
  store.enqueue(siteId, "build");
  expect(await runNext(deps, store)).toBe("done");
  // Counted by hand: mocks are cleared between tests, and these run side by side.
  const calls = { copy: 0, critic: 0, compliance: 0 };
  const writeCopy = deps.ai.writeCopy.bind(deps.ai);
  deps.ai.writeCopy = (...args) => {
    calls.copy++;
    return writeCopy(...args);
  };
  const review = deps.agent.review.bind(deps.agent);
  deps.agent = {
    review: (input) => {
      calls.critic++;
      return review(input);
    },
  };
  deps.compliance = {
    check: async () => {
      calls.compliance++;
      return { findings: [], costUsd: 0, ran: true };
    },
  };
  return { ...site, record, calls };
}

async function rebuild(
  { deps, store, siteId }: { deps: PipelineDeps; store: MemoryStore; siteId: string },
  payload: Record<string, unknown> = {},
): Promise<SiteConfig13> {
  await store.updateSite(siteId, { status: "building" });
  store.enqueue(siteId, "build", { rebuild: true, ...payload });
  expect(await runNext(deps, store)).toBe("done");
  return siteConfig13Schema.parse((await store.loadSite(siteId)).config);
}

const aboutOf = (config: SiteConfig13 | null) =>
  config?.sections.find((section) => section.id === "sobre")?.content as { text: string };

describe.concurrent("rebuild after a client's change", { timeout: 240_000 }, () => {
  it("a new phone number calls no model and changes nothing else", async () => {
    const site = await live();
    const before = structuredClone(site.record.config) as SiteConfig13;
    site.record.draft = {
      ...site.record.draft,
      contact: { ...site.record.draft.contact, whatsapp: "5535988887777" },
      edits: { pending: ["contato"] },
    };
    const next = await rebuild(site);
    expect(site.calls.copy).toBe(0);
    expect(site.calls.critic).toBe(0);
    expect(site.calls.compliance).toBe(0);
    expect(next.business.contact.whatsapp).toBe("5535988887777");
    expect(next.sections).toEqual(before.sections);
    expect(next.design).toEqual(before.design);
    expect(site.record.draft.edits?.pending).toBeUndefined();
    expect(site.record.status).toBe("awaiting_approval");
  });

  it("the client's own text goes in as typed, read only by the compliance task", async () => {
    const site = await live();
    site.record.draft = {
      ...site.record.draft,
      edits: { pending: ["textos"], texts: { "sections.sobre.content.text": "Do meu jeito." } },
    };
    const next = await rebuild(site);
    expect(aboutOf(next).text).toBe("Do meu jeito.");
    expect(next.ai.userEditedFields).toContain("sections.sobre.content.text");
    expect(site.calls.copy).toBe(0);
    expect(site.calls.critic).toBe(0);
    expect(site.calls.compliance).toBeGreaterThan(0);
    // The next build keeps it too.
    expect(aboutOf(await rebuild(site)).text).toBe("Do meu jeito.");
  });

  it("telling more about the business writes the text again, but not over the client's", async () => {
    const site = await live();
    site.record.draft = {
      ...site.record.draft,
      edits: { rewrite: true, texts: { "sections.sobre.content.text": "Do meu jeito." } },
    };
    const next = await rebuild(site);
    expect(site.calls.copy).toBe(1);
    expect(site.calls.critic).toBeGreaterThan(0);
    expect(aboutOf(next).text).toBe("Do meu jeito.");
    expect(site.record.draft.edits?.rewrite).toBeUndefined();
  });

  it("the team's notes still reach the copy step", async () => {
    const site = await live();
    await rebuild(site, { adminNotes: ["Mais curto."] });
    expect(site.calls.copy).toBe(1);
  });

  it("keeps the composition the last build ended with", async () => {
    const site = await live();
    const config = site.record.config as SiteConfig13;
    const variants = { ...config.design.identity?.sectionVariants, faq: "faq-kept" };
    if (config.design.identity) config.design.identity.sectionVariants = variants;
    site.record.config = config;
    const next = await rebuild(site);
    expect(next.design.identity?.sectionVariants).toEqual(variants);
  });

  it("a build that ends in an incident keeps the changes pending", async () => {
    const site = await live();
    site.record.draft = { ...site.record.draft, edits: { pending: ["contato"] } };
    site.deps.browserChecks = async () => ({
      findings: [{ check: "page-weight", severity: "high", where: "page", message: "Peso." }],
      screenshots: [],
      metrics: [],
    });
    await rebuild(site);
    expect(site.record.status).toBe("needs_attention");
    expect(site.record.draft.edits?.pending).toEqual(["contato"]);
  });

  it("after an incident the refused text is written and checked again", async () => {
    const site = await live();
    site.store.events.push({
      siteId: site.siteId,
      kind: "review_needs_attention",
      message: "Incidente.",
    });
    await rebuild(site);
    expect(site.calls.copy).toBe(1);
    expect(site.calls.compliance).toBeGreaterThan(0);
  });

  it("the team's release counts the changes as built", async () => {
    const site = await live();
    site.record.draft = { ...site.record.draft, edits: { pending: ["contato"] } };
    await rebuild(site, { release: true });
    expect(site.record.draft.edits?.pending).toBeUndefined();
  });

  it("an answer saved while the site was being built stays pending", async () => {
    const site = await live();
    site.record.draft = { ...site.record.draft, edits: { pending: ["contato"] } };
    const upload = site.deps.previews.upload.bind(site.deps.previews);
    site.deps.previews.upload = async (...args) => {
      site.record.draft = {
        ...site.record.draft,
        contact: { ...site.record.draft.contact, email: "novo@exemplo.com" },
      };
      return upload(...args);
    };
    await rebuild(site);
    expect(site.record.draft.edits?.pending).toEqual(["contato"]);
    expect(site.record.draft.contact?.email).toBe("novo@exemplo.com");
  });
});

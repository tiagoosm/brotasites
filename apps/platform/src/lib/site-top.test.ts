import { clientFixMessage, REVIEW_INCIDENT_MESSAGE } from "@brotasites/schema/job-error";
import { describe, expect, it } from "vitest";
import { type TopInput, topOf } from "./site-top";

const site = (status: string, extra: Partial<TopInput["site"]> = {}): TopInput => ({
  site: {
    id: "s1",
    status,
    status_message: null,
    subdomain: "padaria-do-ze",
    preview_token: "t",
    approved_direction: "d1",
    ...extra,
  },
  completed: ["negocio"],
  pending: 0,
  paid: false,
  canRenew: false,
});
const action = (input: TopInput) => topOf(input).action;

describe("topOf: one main action per status", () => {
  it.each([
    ["draft", "Continuar respondendo"],
    ["awaiting_direction_choice", "Escolher o visual"],
    ["needs_attention", "Revisar as respostas"],
  ])("%s, before the look is chosen: %s", (status, label) => {
    const input = site(status, { approved_direction: null, subdomain: null });
    expect(action(input)?.label).toBe(label);
    expect(topOf(input).address).toBeNull();
  });
  it("opens the first unanswered step of a draft", () => {
    expect(action(site("draft", { approved_direction: null }))).toMatchObject({
      href: "/criar/s1/marca",
    });
  });
  it.each(["generating_directions", "building", "in_review", "publishing"])(
    "%s: we are working, nothing to do",
    (status) => {
      expect(topOf(site(status))).toMatchObject({ busy: true, action: null });
    },
  );
  it("a finished site: pay and publish, or the address first", () => {
    expect(action(site("awaiting_approval"))).toEqual({
      kind: "approve",
      label: "Aprovar e publicar",
    });
    expect(action(site("awaiting_approval", { subdomain: null }))).toEqual({
      kind: "link",
      label: "Publicar",
      href: "/meus-sites/s1/publicar",
    });
  });
  it("a new version of a paid site: publish the changes, with the live address still there", () => {
    const top = topOf({ ...site("awaiting_approval"), paid: true });
    expect(top.action?.label).toBe("Publicar as mudanças");
    expect(top.address).toMatch(/^https:\/\/padaria-do-ze\./);
  });
  it("changes waiting: publishing now would leave them out, so the update comes first", () => {
    expect(action({ ...site("awaiting_approval"), pending: 2 })).toBeNull();
  });
  it("live: the address, and renewing once it opens", () => {
    const top = topOf(site("live"));
    expect(top.address).toMatch(/^https:\/\/padaria-do-ze\./);
    expect(top.action).toBeNull();
    expect(action({ ...site("live"), canRenew: true })).toEqual({
      kind: "link",
      label: "Renovar",
      href: "#renovacao",
    });
  });
  it("grace: renew while it opens", () => {
    expect(action({ ...site("grace"), canRenew: true })?.label).toBe("Renovar");
    expect(topOf(site("grace")).address).not.toBeNull();
  });
  it("offline: only the owner's own pause can be undone here", () => {
    expect(action(site("offline", { offline_by: "owner" }))).toEqual({
      kind: "online",
      label: "Recolocar no ar",
    });
    expect(action(site("offline", { offline_by: "admin" }))).toBeNull();
    expect(action(site("offline", { offline_by: "system" }))).toBeNull();
    expect(
      action(site("offline", { offline_by: "owner", delete_after: "2026-12-30T00:00:00Z" })),
    ).toBeNull();
    expect(topOf(site("offline")).address).toBeNull();
  });
  it("suspended: nothing to do, no address", () => {
    expect(topOf(site("suspended"))).toMatchObject({ action: null, address: null });
  });
  it("a failed build: try again, unless the team is finishing it", () => {
    expect(action(site("needs_attention"))).toEqual({ kind: "rebuild", label: "Tentar de novo" });
    const finishing = topOf(site("needs_attention", { status_message: REVIEW_INCIDENT_MESSAGE }));
    expect(finishing).toMatchObject({ label: "Finalizando o seu site", action: null });
    const status_message = clientFixMessage(["troque a foto."]);
    expect(topOf(site("needs_attention", { status_message }))).toMatchObject({
      label: "Falta um ajuste seu",
      text: "Troque a foto. Depois, toque em “Tentar de novo”.",
      action: { kind: "rebuild" },
    });
  });
});

describe("the team's own site (E67): no payment in it", () => {
  const free = (status: string, extra: Partial<TopInput> = {}) => ({
    ...site(status),
    free: true,
    ...extra,
  });
  it("publishes by courtesy, and the wait does not speak of a payment", () => {
    expect(action(free("awaiting_approval"))).toEqual({
      kind: "approve",
      label: "Publicar (cortesia da equipe)",
    });
    expect(topOf(free("publishing")).text).not.toMatch(/pagamento/i);
    expect(topOf(site("publishing")).text).toMatch(/Pagamento recebido/);
  });
  it("a change to a site already online is a new version, as for everyone", () => {
    expect(action(free("awaiting_approval", { paid: true }))?.label).toBe("Publicar as mudanças");
  });
});

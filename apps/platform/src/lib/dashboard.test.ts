import { clientFixMessage, REVIEW_INCIDENT_MESSAGE } from "@brotasites/schema/job-error";
import { describe, expect, it } from "vitest";
import { adjustmentsDaysOf, pricing } from "@/config/pricing";
import {
  accountNotices,
  addMonths,
  brazilDay,
  type DashboardSite,
  idleDeadline,
  includedWindow,
  milestones,
  noticeHref,
  noticeText,
  resumeLabel,
  resumeStep,
  siteAction,
  siteCard,
  sortSites,
} from "./dashboard";
import { isVariantPath, publicVariantPath } from "./public-variant";
import { statusInfo } from "./site-status";

const site = (patch: Partial<DashboardSite> = {}): DashboardSite => ({
  id: "7d1c1a52-2f0e-4c39-9a35-6b1f4a8e2c10",
  name: "Padaria do Zé",
  status: "draft",
  subdomain: null,
  statusMessage: null,
  createdAt: "2026-10-01T12:00:00Z",
  updatedAt: "2026-10-02T12:00:00Z",
  approvedAt: null,
  publishedAt: null,
  completed: [],
  directionsReadyAt: null,
  builtAt: null,
  ...patch,
});

describe("what publishing includes", () => {
  it("counts hosting and changes from the publishing day, in Brazil's calendar", () => {
    const window = includedWindow(
      "2026-10-29T15:00:00Z",
      "completo",
      new Date("2026-11-08T15:00:00Z"),
    );
    expect(window).toEqual({
      hostingUntil: "29/10/2027",
      hostingEnded: false,
      adjustmentDaysLeft: adjustmentsDaysOf(pricing.defaultPlan) - 10,
      adjustmentsUntil: "28/11/2026",
    });
  });

  it("counts the changes of each plan: 7 days, 30 days or 12 months (E50)", () => {
    const now = new Date("2026-11-08T15:00:00Z");
    expect(includedWindow("2026-10-29T15:00:00Z", "essencial", now)?.adjustmentDaysLeft).toBe(0);
    expect(includedWindow("2026-11-05T15:00:00Z", "essencial", now)?.adjustmentDaysLeft).toBe(4);
    expect(includedWindow("2026-10-29T15:00:00Z", "completo", now)?.adjustmentDaysLeft).toBe(20);
    // Premium: until the same day 12 months later (29/10/2027), 355 days from 08/11/2026.
    expect(includedWindow("2026-10-29T15:00:00Z", "premium", now)?.adjustmentDaysLeft).toBe(355);
  });

  it("uses São Paulo's day, not UTC's", () => {
    // 01:30 UTC on Nov 1st is still Oct 31st at 22:30 in São Paulo.
    expect(brazilDay(new Date("2026-11-01T01:30:00Z"))).toEqual([2026, 10, 31]);
    const window = includedWindow(
      "2026-11-01T01:30:00Z",
      "completo",
      new Date("2026-11-01T02:00:00Z"),
    );
    expect(window?.hostingUntil).toBe("31/10/2027");
    expect(window?.adjustmentDaysLeft).toBe(adjustmentsDaysOf(pricing.defaultPlan));
  });

  it("turns the year and keeps short months right", () => {
    expect(
      includedWindow("2026-12-20T15:00:00Z", "completo", new Date("2027-01-04T15:00:00Z")),
    ).toEqual({
      hostingUntil: "20/12/2027",
      hostingEnded: false,
      adjustmentDaysLeft: adjustmentsDaysOf(pricing.defaultPlan) - 15,
      adjustmentsUntil: "19/01/2027",
    });
    expect(addMonths([2028, 2, 29], 12)).toEqual([2029, 2, 28]);
    expect(addMonths([2026, 1, 31], 1)).toEqual([2026, 2, 28]);
  });

  it("ends the changes window and the hosting", () => {
    const later = includedWindow(
      "2026-01-10T15:00:00Z",
      "completo",
      new Date("2027-01-11T15:00:00Z"),
    );
    expect(later?.adjustmentDaysLeft).toBe(0);
    expect(later?.hostingEnded).toBe(true);
  });

  it("is empty before publishing", () => {
    expect(includedWindow(null)).toBeNull();
    expect(includedWindow("not a date")).toBeNull();
  });
});

describe("each site's card (E26: what needs the person, inside its own card)", () => {
  it("puts the sites waiting on the person first, most urgent first", () => {
    const sorted = sortSites([
      site({ id: "a", status: "draft", completed: ["negocio"] }),
      site({ id: "b", status: "awaiting_approval" }),
      site({ id: "c", status: "needs_attention", statusMessage: "Falta uma foto da fachada." }),
      site({ id: "d", status: "awaiting_direction_choice" }),
      site({ id: "e", status: "building", updatedAt: "2026-10-05T12:00:00Z" }),
      site({ id: "f", status: "live" }),
    ]);
    expect(sorted.map((item) => item.id)).toEqual(["c", "d", "b", "a", "e", "f"]);
  });

  it("gives each card a badge, a sentence and one action", () => {
    const draft = siteCard(site({ id: "a", status: "draft", completed: ["negocio"] }));
    expect(draft).toEqual({
      badge: { label: "Sua vez", tone: "your-turn" },
      sentence: "Continue de onde parou: passo 2 de 5 (Marca e sensação).",
      action: { label: "Continuar", href: "/criar/a/marca" },
      yourTurn: true,
    });
    expect(siteCard(site({ status: "awaiting_direction_choice" })).sentence).toBe(
      "Escolha uma das 3 direções.",
    );
    const problem = siteCard(
      site({ status: "needs_attention", statusMessage: "Falta uma foto da fachada." }),
    );
    expect(problem.badge).toEqual({ label: "Precisa de atenção", tone: "problem" });
    expect(problem.sentence).toBe("Falta uma foto da fachada.");
    expect(problem.action.label).toBe("Abrir");
    // E56 PR 3: the review cascade's incident is the team's work, not a problem for the client.
    const finishing = siteCard(
      site({ status: "needs_attention", statusMessage: REVIEW_INCIDENT_MESSAGE }),
    );
    expect(finishing.badge).toEqual({ label: "Finalizando", tone: "working" });
    expect(finishing.sentence).toBe(REVIEW_INCIDENT_MESSAGE);
    // E64: something only the client can change.
    const statusMessage = clientFixMessage(["troque a foto."]);
    expect(siteCard(site({ status: "needs_attention", statusMessage }))).toMatchObject({
      badge: { label: "Sua vez" },
      sentence: statusMessage,
      yourTurn: true,
    });
    expect(finishing.yourTurn).toBe(false);
    expect(siteCard(site({ status: "building" })).badge).toEqual({
      label: "Gerando",
      tone: "working",
    });
    expect(siteCard(site({ status: "building" })).yourTurn).toBe(false);
    const live = siteCard(site({ status: "live" }));
    expect(live.badge).toEqual({ label: "No ar", tone: "live" });
    expect(live.sentence).toBe(statusInfo.live.text);
  });

  it("shows the account's notices only when there are some", () => {
    expect(accountNotices({ emailConfirmed: false, fullName: "" }).map((n) => n.key)).toEqual([
      "email",
      "profile",
    ]);
    expect(accountNotices({ emailConfirmed: true, fullName: "Zé" })).toEqual([]);
  });
});

describe("site cards", () => {
  it("offers the right button for the moment", () => {
    expect(siteAction(site({ status: "draft", completed: [] })).label).toBe("Continuar");
    expect(siteAction(site({ status: "awaiting_direction_choice" })).label).toBe(
      "Escolher direção",
    );
    expect(siteAction(site({ status: "awaiting_approval" }))).toEqual({
      label: "Publicar",
      href: "/meus-sites/7d1c1a52-2f0e-4c39-9a35-6b1f4a8e2c10/publicar",
    });
    // E50: the copy only after the 7 guarantee days, in a plan with a copy.
    const longAgo = "2026-01-01T12:00:00Z";
    expect(siteAction(site({ status: "live", plan: "completo", paidAt: longAgo })).label).toBe(
      "Baixar o site",
    );
    expect(
      siteAction(site({ status: "live", plan: "completo", paidAt: new Date().toISOString() }))
        .label,
    ).toBe("Abrir");
    expect(siteAction(site({ status: "live", plan: "essencial", paidAt: longAgo })).label).toBe(
      "Abrir",
    );
    // E54: in grace the client's move is to renew, on the site's page.
    expect(siteAction(site({ status: "grace", plan: "completo", paidAt: longAgo }))).toEqual({
      label: "Renovar",
      href: "/meus-sites/7d1c1a52-2f0e-4c39-9a35-6b1f4a8e2c10#renovacao",
    });
    expect(siteAction(site({ status: "building" })).label).toBe("Abrir");
    // A draft saved by the former 7-step form: the old slugs are ignored, nothing breaks.
    expect(
      resumeStep(["negocio", "marca", "secoes", "conteudo", "contato", "direcao", "endereco"]),
    ).toEqual({ slug: "contato", title: "Contato", number: 5 });
    expect(resumeStep(["negocio", "direcao"])).toEqual({
      slug: "marca",
      title: "Marca e sensação",
      number: 2,
    });
    expect(resumeLabel(["negocio"])).toBe("passo 2 de 5 (Marca e sensação)");
  });

  it("lists only the milestones that happened", () => {
    expect(milestones(site()).map((step) => step.label)).toEqual(["Criado"]);
    expect(
      milestones(
        site({
          directionsReadyAt: "2026-10-03T12:00:00Z",
          builtAt: "2026-10-04T12:00:00Z",
          approvedAt: "2026-10-05T12:00:00Z",
          publishedAt: "2026-10-05T13:00:00Z",
        }),
      ).map((step) => step.label),
    ).toEqual(["Criado", "Direções prontas", "Em revisão", "Aprovado", "Publicado"]);
  });
});

describe("notices", () => {
  it("writes each kind's sentence from the kind, never stored text", () => {
    expect(noticeText("directions_ready", "Padaria do Zé")).toBe(
      "As 3 direções de Padaria do Zé estão prontas.",
    );
    expect(noticeText("site_published", undefined)).toBe("Seu site está no ar.");
    expect(noticeText("email_confirmed", "x")).toBe("Seu e-mail foi confirmado.");
    expect(noticeText("site_suspended", "Padaria")).toContain("Veja os motivos na página do site");
  });

  it("leads to the right page", () => {
    expect(noticeHref({ kind: "site_published", siteId: "abc" })).toBe("/meus-sites/abc");
    expect(noticeHref({ kind: "email_confirmed", siteId: null })).toBe("/meus-sites");
  });
});

describe("public pages per session", () => {
  it("serves the visitor or signed-in page under the same address", () => {
    expect(publicVariantPath("/", false)).toBe("/visitante");
    expect(publicVariantPath("/", true)).toBe("/logado");
    expect(publicVariantPath("/ajuda", true)).toBe("/logado/ajuda");
    expect(publicVariantPath("/ajuda/", false)).toBe("/visitante/ajuda");
    expect(publicVariantPath("/meus-sites", true)).toBeNull();
    expect(publicVariantPath("/conta", true)).toBeNull();
  });

  it("never serves the internal addresses themselves", () => {
    expect(isVariantPath("/logado")).toBe(true);
    expect(isVariantPath("/visitante/ajuda")).toBe(true);
    expect(isVariantPath("/conta")).toBe(false);
    expect(isVariantPath("/")).toBe(false);
  });
});

describe("domain notices (E25)", () => {
  it("say what happened with the own domain and lead to it on the site's page", () => {
    expect(noticeText("domain_active", "Padaria do Zé")).toBe(
      "O domínio de Padaria do Zé está no ar.",
    );
    expect(noticeText("domain_failed", "Padaria do Zé")).toBe(
      "O domínio de Padaria do Zé não pôde ser ligado. Escolha outro nome na página do site.",
    );
    expect(noticeHref({ kind: "domain_failed", siteId: "s1" })).toBe("/meus-sites/s1#dominio");
    expect(noticeHref({ kind: "site_published", siteId: "s1" })).toBe("/meus-sites/s1");
  });
});

describe("renewal notices (E54)", () => {
  it("say what changes for the site and what to do, and lead to the renewal block", () => {
    expect(noticeText("renewal_due", "Padaria do Zé", 30)).toBe(
      "A hospedagem de Padaria do Zé termina em 30 dias. Renove para o site continuar no ar.",
    );
    expect(noticeText("renewal_due", "Padaria do Zé", 1)).toBe(
      "A hospedagem de Padaria do Zé termina amanhã. Renove para o site continuar no ar.",
    );
    expect(noticeText("site_in_grace", "Padaria do Zé")).toBe(
      "A hospedagem de Padaria do Zé terminou. O site fica no ar por mais 30 dias para você renovar ou baixar uma cópia.",
    );
    expect(noticeText("site_offline_unpaid", "Padaria do Zé")).toBe(
      "Padaria do Zé saiu do ar porque a hospedagem não foi renovada. Veja na página do site o que ainda dá para fazer.",
    );
    expect(noticeText("site_renewed", "Padaria do Zé")).toBe(
      "A renovação de Padaria do Zé foi confirmada. O site está no ar.",
    );
    for (const kind of [
      "renewal_due",
      "site_in_grace",
      "site_offline_unpaid",
      "site_renewed",
    ] as const) {
      expect(noticeHref({ kind, siteId: "s1" })).toBe("/meus-sites/s1#renovacao");
    }
  });
});

describe("the team's own sites and courtesies (E67)", () => {
  const idle = { status: "draft", lastActivityAt: "2026-10-01T12:00:00Z" };
  it("are never deleted for being idle; a client's still is", () => {
    expect(idleDeadline(site({ ...idle, free: true }))).toBeNull();
    expect(idleDeadline(site(idle))).not.toBeNull();
  });
  it("offer the copy at once, without a payment", () => {
    expect(siteAction(site({ status: "live", free: true })).label).toBe("Baixar o site");
    expect(siteAction(site({ status: "live" })).label).toBe("Abrir");
  });
  it("say nothing of a payment while publishing", () => {
    expect(siteCard(site({ status: "publishing", free: true })).sentence).not.toMatch(/pagamento/i);
  });
});

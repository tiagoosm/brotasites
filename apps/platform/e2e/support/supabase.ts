import { readFileSync } from "node:fs";
import type { BrowserContext, Page, Route } from "@playwright/test";
import { isPlanId, type PlanId, planAmountCents, planIds } from "../../src/config/pricing";
import { type AnalyticsRow, analyticsOf } from "../../src/lib/admin/analytics";
import { type FixedCost, spendingOf } from "../../src/lib/admin/spending";
import { buckets, parsePeriod } from "../../src/lib/admin/trends";
import { nameProblem, typedLabel } from "../../src/lib/domains/suggestions";

// A fake Supabase for e2e: the platform points at http://localhost:54390 (see
// playwright.config.ts), the session is a cookie made here and every auth, database and
// storage call from the browser is answered by the test. The platform's server reaches the same
// address, answered by fake-supabase.mjs (sessions, the account routes). The platform's own
// data route handlers (/api/...) are answered here, so nothing reaches a real project.

export const SUPABASE = "http://localhost:54390";
/** The session cookie's name for that address (@supabase/ssr: sb-<first label>-auth-token). */
export const SESSION_COOKIE = "sb-localhost-auth-token";
export const USER = { id: "1c0a7b5e-9d2f-4f61-8b3a-5e7d9c2a4f10", email: "ze@padariadoze.com.br" };
export const SITE = "7d1c1a52-2f0e-4c39-9a35-6b1f4a8e2c10";
export const PAYMENT = "9e2b4c6d-8f0a-4b1c-a3d5-e7f9a1b3c5d7";
/** E50: the pending payment of each plan (PAYMENT for the default, Completo). */
export const paymentIdOf = (plan: PlanId) =>
  plan === "completo" ? PAYMENT : `${PAYMENT.slice(0, -2)}${plan === "essencial" ? "e1" : "f1"}`;

export const photoBytes = readFileSync(
  new URL("../../../../packages/templates/e2e/fixture/assets/hero.jpg", import.meta.url),
);

const base64url = (value: string) => Buffer.from(value).toString("base64url");

/**
 * A session cookie in the format @supabase/ssr reads. The token is checked via /auth/v1/user (by
 * the test in the browser, by fake-supabase.mjs on the server). Confirmed email unless told.
 */
export async function signIn(
  context: BrowserContext,
  options: { confirmed?: boolean; user?: { id: string; email: string } } = {},
) {
  const confirmed = options.confirmed ?? true;
  const who = options.user ?? USER;
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const token = [
    base64url(JSON.stringify({ alg: "HS256", typ: "JWT" })),
    base64url(
      JSON.stringify({
        sub: who.id,
        email: who.email,
        role: "authenticated",
        aud: "authenticated",
        aal: "aal1",
        exp,
        email_confirmed_at: confirmed ? "2026-10-21T00:00:00Z" : null,
      }),
    ),
    "assinatura",
  ].join(".");
  const user = {
    ...who,
    aud: "authenticated",
    role: "authenticated",
    app_metadata: {},
    user_metadata: {},
    email_confirmed_at: confirmed ? "2026-10-21T00:00:00Z" : null,
    created_at: "2026-10-21T00:00:00Z",
  };
  const session = {
    access_token: token,
    token_type: "bearer",
    expires_in: 3600,
    expires_at: exp,
    refresh_token: "r",
    user,
  };
  await context.addCookies([
    {
      name: SESSION_COOKIE,
      value: `base64-${base64url(JSON.stringify(session))}`,
      domain: "localhost",
      path: "/",
    },
  ]);
  return user;
}

export interface FakeDirection {
  id: string;
  round: number;
  direction: "fiel-a-marca" | "evolucao" | "contraste";
  identity: {
    personality: string;
    palette: Record<string, string>;
    fontPair: string;
    heroVariant: string;
  };
  source: "ai" | "engine";
  screenshots: string[];
  /** E64: what the AI says of its drawing. */
  sentence?: string;
}

export interface FakeState {
  /** The person's site, or null before /criar creates one. */
  site: {
    id: string;
    subdomain: string | null;
    status: string;
    round: number;
    schema_version: "1.2";
    status_message: string | null;
    preview_token: string | null;
    approved_direction: string | null;
    published_at?: string | null;
    offline_by?: "owner" | "admin" | "system" | null;
    offline_public_reason?: string | null;
    delete_after?: string | null;
    deletion_by?: "owner" | "admin" | null;
    created_at: string;
    updated_at: string;
  } | null;
  draft: Record<string, unknown>;
  completed: string[];
  /** The config of the last build (E59 PR 5): the words the site shows. */
  config?: unknown;
  directions: FakeDirection[];
  events: { id: number; kind: string; message: string; created_at: string }[];
  /** Addresses taken by someone else. */
  taken: string[];
  /** Every call to a database function, in order. */
  rpc: { name: string; body: Record<string, unknown> }[];
  /** Every draft saved to the account. */
  saved: { draft: Record<string, unknown>; completed: string[] }[];
  uploads: string[];
  removed: string[];
  /** Calls to the platform's route handlers. */
  api: string[];
  /** The person is on the admins list (is_admin). */
  admin?: boolean;
  /** On the list but not an admin yet (is_admin_member; with the switch on and no code). */
  member?: boolean;
  /** The team's second-factor switch (E33, team_settings): off unless a test turns it on. */
  secondFactor?: boolean;
  /** The site's latest job (E34: a stuck one offers "Tentar de novo"). */
  job?: { id: string; status: string; created_at: string; started_at?: string | null } | null;
  /** What /api/jobs/start answers (E34). */
  jobStarts?: boolean;
  /** Whether generation is set up, as the overview reports it (E34). */
  generation?: {
    enforced: boolean;
    ready: boolean;
    missing: string[];
    stuckJobs: number;
    stuckMinutes: number;
    stuckRunningMinutes?: number;
  };
  /** E39: the site's jobs as the admin API returns them (masked, explained). */
  adminJobs?: Record<string, unknown>[];
  /** E46: the newest reviewer report the admin API returns, in place of the default one. */
  adminReport?: Record<string, unknown>;
  /** E46: "Liberar para o cliente", as the admin API reports it. */
  release?: { available: boolean; reason?: string };
  /** E39: the queue row's short failure line. */
  failure?: { step: string; summary: string; at: string } | null;
  /** E52: what "Hoje" answers, in place of the one derived from the site. */
  today?: { items: Record<string, unknown>[]; unreadable: string[] };
  /** E52: what Sites > "Em produção" and "Precisam de atenção" answer, for both views. */
  pipeline?: { rows: Record<string, unknown>[]; unreadable: string[]; truncated?: boolean };
  /** E52: what Serviços > "Uso" answers, in place of the default (nothing collected). */
  services?: Record<string, unknown>;
  /** Panel step 3: the typed monthly costs, real revenue, and a month that could not be read. */
  fixedCosts?: FixedCost[];
  monthRevenue?: { netBrl: number; previousNetBrl: number };
  monthUnread?: boolean;
  /** E52 PR 5: what /api/admin/trends answers, per period; the default has test payments only. */
  trends?: (period: string) => Record<string, unknown>;
  trendsFail?: boolean;
  /** Panel step 4: what the database answers for "Análises" (2027-01-10); none fails. */
  analytics?: AnalyticsRow;
  siteVisitsState?: "ok" | "not_configured" | "unreadable";
  /** E52 PR 6: Sistema. The pause, sources that could not be read, and the team's log. */
  system?: {
    paused: boolean;
    reason: string | null;
    unreadable?: string[];
    audit?: Record<string, unknown>[];
  };
  /** E52: the status "Atualizar agora" answers (200 by default; 429 is "too_soon"). */
  servicesRefresh?: number;
  /** E52: side reads of Sites > "No ar" that failed. */
  sitesUnreadable?: string[];
  /** Sites > "Todos": the rows (default: the one site), or a read that fails. */
  allSites?: Record<string, unknown>[];
  allSitesFail?: boolean;
  /** Bodies posted to the admin route handlers, by path. */
  adminPosts: { path: string; body: Record<string, unknown> }[];
  /** Rounds of directions used on the site, the free ones and when the next one opens (E24). */
  quota: { used: number; free: number; availableAt: string | null; unlimited?: boolean };
  /** E67: the site was published by the team's courtesy. */
  courtesy?: boolean;
  /** The account already has another unpaid site in progress (E24): creating answers 409. */
  openSiteId?: string | null;
  /** E42: the team's "Retirada do ar" log, newest first, as the admin API returns it. */
  takedownLog?: Record<string, unknown>[];
  /** E42: what "Excluir agora" would refuse. */
  deleteBlockers?: { job: boolean; payment: boolean };
  /** E42: the published sites the team's list shows (defaults to the one site). */
  adminSites?: NonNullable<FakeState["site"]>[];
  /** E44: the bot check's diagnosis on the overview (never a key). */
  captcha?: {
    mode: "turnstile" | "simulated" | "off" | "misconfigured";
    siteKey: "production" | "test" | "unexpected" | "missing";
    production: boolean;
    warning: string | null;
  };
  /** E43: the site's publication payment, as the owner reads it (E50: with its plan). */
  payments?: { amount_cents: number; paid_at: string | null; status: string; plan?: string }[];
  /**
   * E53: the pending payment's own columns as the owner reads them (provider, method, expiry,
   * failure reason, status), merged over the plan's pending row. Changed during a test to show
   * what the webhook would write; the browser only ever reads it.
   */
  paymentRow?: Record<string, unknown>;
  /** E53: what /api/payments/<id>/checkout and /pix answer (the address to go to). */
  checkoutUrl?: string;
  /** E54: what GET /api/sites/:id/renewal answers, and the renewal checkout's address. */
  renewal?: Record<string, unknown>;
  renewalCheckoutUrl?: string;
  pixUrl?: string;
  /** E50: the plans sent to /approve, in order. */
  approvedPlans?: string[];
  /** E64: /approve was told that the new look was accepted. */
  acceptedNewLook?: boolean;
  /** E43: the withdrawal (refund request), as the owner and the team read it. */
  refunds?: {
    id?: string;
    amount_cents: number;
    status: "requested" | "refunded";
    requested_at: string;
    resolved_at: string | null;
    note?: string | null;
    /** E53 PR 4: the payment's provider and method, as the team's site page reads them. */
    kind?: "withdrawal" | "team";
    provider?: string | null;
    method?: string | null;
    paid_at?: string | null;
  }[];
  /** E53 PR 4: what "Reembolsar na Stripe" answers (the route's refund state, or an error). */
  stripeRefund?: { state: string } | { error: string; status: number };
  /** E42: the client's takedown requests, in order. */
  takedowns?: { action: string; body: Record<string, unknown> }[];
  /** The site was discarded (POST /api/sites/:id/discard). */
  discarded?: boolean;
  /** Admin reads with their query string (E24 panel: search, filters, pages). */
  adminGets: string[];
  /** The AI spend of the panel's fake (E24); empty means "sem dados ainda". */
  spentUsd?: number;
  /** The AI ceiling's notice, when the account reached it. */
  aiCeiling?: string;
  /** E56: the average AI cost per site in the costs panel (0.75 when unset). */
  averagePerSiteUsd?: number;
  /** E51: the domain BrotaSites registers (off unless `automated`). */
  managed?: FakeManaged;
  /** E51 part 4: the team's list of domain orders (a copy per test). */
  domainOrders?: Record<string, unknown>[];
}

export interface FakeManaged {
  automated: boolean;
  included?: boolean;
  order?: {
    domain: string;
    step: string;
    slowRegistry: boolean;
    registersFrom?: string | null;
  } | null;
  /** The names offered first (the default: three from "Padaria do Zé"). */
  available?: string[];
  /** A domain connected before E59, still working. */
  connected?: string;
  /** No registrar answers the search. */
  searchDown?: boolean;
  /** What a new order says about the day it registers. */
  registersFrom?: string;
  /** What the client sent when confirming. */
  confirmed?: Record<string, unknown>;
}

export function siteRow(status = "draft", extra: Partial<NonNullable<FakeState["site"]>> = {}) {
  return {
    id: SITE,
    subdomain: null,
    status,
    round: 0,
    schema_version: "1.2" as const,
    status_message: null,
    preview_token: null,
    approved_direction: null,
    created_at: "2026-10-28T10:00:00Z",
    updated_at: "2026-10-28T10:00:00Z",
    ...extra,
  };
}

/** Answers that meet the minimum to generate (docs/form-flow.md). */
export const padaria = {
  business: {
    name: "Padaria do Zé",
    category: "padaria",
    city: "Santa Rita do Sapucaí",
    state: "MG",
    description: "Padaria de bairro com pão de fermentação natural desde 1998.",
  },
  content: { services: [{ name: "Pão de fermentação natural" }] },
  contact: {
    whatsapp: "5535999990000",
    hasFixedAddress: true,
    street: "Rua das Flores",
    serviceArea: [],
    openingHours: { mode: "byAppointment", rules: [] },
  },
};

const stepSlugs = ["negocio", "marca", "secoes", "conteudo", "contato"];

/** The steps before `slug`, as completed. */
export const allBefore = (slug: string) => {
  const index = stepSlugs.indexOf(slug);
  if (index === -1) throw new Error(`not a step of the 5-step form: ${slug}`);
  return stepSlugs.slice(0, index);
};

/** Opens what the site page keeps folded at its end (E59 PR 5). */
export async function openFold(page: Page, title: string) {
  const fold = page.locator("details").filter({ has: page.locator("summary", { hasText: title }) });
  if ((await fold.getAttribute("open")) === null) await fold.locator("summary").click();
}
export const MANAGE = "Tirar do ar, desistir ou excluir";

/** The 5 steps, all answered. */
export const allSteps = [...stepSlugs];

export async function fakeSupabase(
  context: BrowserContext,
  user: object,
  initial: Partial<FakeState> = {},
): Promise<FakeState> {
  const state: FakeState = {
    site: null,
    draft: {},
    completed: [],
    directions: [],
    events: [],
    taken: [],
    rpc: [],
    saved: [],
    uploads: [],
    removed: [],
    api: [],
    adminPosts: [],
    quota: { used: 1, free: 3, availableAt: null },
    adminGets: [],
    ...initial,
  };
  const json = (body: unknown, status = 200) => ({
    status,
    contentType: "application/json",
    body: JSON.stringify(body),
  });
  const event = (kind: string, message: string) =>
    state.events.unshift({
      id: state.events.length + 1,
      kind,
      message,
      created_at: new Date().toISOString(),
    });
  const setStatus = (status: string, extra: Partial<NonNullable<FakeState["site"]>> = {}) => {
    if (state.site) state.site = { ...state.site, status, ...extra };
  };

  // The sites Worker's export link (apps/sites-worker), answered with a tiny zip.
  await context.route("https://previa.sites.localhost/_export/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/zip",
      headers: { "content-disposition": 'attachment; filename="site.zip"' },
      body: Buffer.from("PK\u0005\u0006".padEnd(22, "\u0000"), "binary"),
    }),
  );
  await context.route(`${SUPABASE}/auth/v1/user`, (route) => route.fulfill(json(user)));

  await context.route(`${SUPABASE}/rest/v1/rpc/**`, (route) => {
    const request = route.request();
    const name = new URL(request.url()).pathname.split("/").pop() ?? "";
    const body = (request.postDataJSON() ?? {}) as Record<string, unknown>;
    state.rpc.push({ name, body });
    switch (name) {
      case "subdomain_available":
        return route.fulfill(json(!state.taken.includes(String(body.p_subdomain))));
      case "request_directions":
        setStatus("generating_directions");
        event("directions_requested", "Respostas recebidas. Estamos criando as 3 direções.");
        return route.fulfill(json("job-directions"));
      case "choose_direction":
        setStatus("building", { approved_direction: String(body.p_direction_id) });
        event("direction_chosen", "Direção escolhida. Estamos montando o site.");
        return route.fulfill(json("job-build"));
      case "directions_quota":
        return route.fulfill(json(state.quota));
      case "is_admin":
        return route.fulfill(json(state.admin === true));
      case "is_admin_member":
        return route.fulfill(json(state.admin === true || state.member === true));
      case "second_factor_required":
        return route.fulfill(json(state.secondFactor === true));
      case "request_rebuild":
        setStatus("building");
        return route.fulfill(json("job-rebuild"));
      default:
        return route.fulfill(json({ message: "unknown function" }, 404));
    }
  });

  await context.route(`${SUPABASE}/rest/v1/**`, (route) => {
    const request = route.request();
    const url = new URL(request.url());
    // Routes added later win in Playwright: hand database functions to their own handler.
    if (url.pathname.includes("/rest/v1/rpc/")) return route.fallback();
    const table = url.pathname.split("/").pop();
    const method = request.method();
    const one = request.headers().accept?.includes("vnd.pgrst.object+json");
    const answer = (rows: unknown[]) => route.fulfill(json(one ? (rows[0] ?? null) : rows));
    const idFilter = url.searchParams.get("id");

    if (table === "sites") {
      if (method === "GET") {
        if (!state.site || (idFilter && idFilter !== `eq.${state.site.id}`)) return answer([]);
        const select = url.searchParams.get("select") ?? "";
        const row = select.includes("site_configs")
          ? { ...state.site, site_configs: { draft: state.draft, completed: state.completed } }
          : state.site;
        return answer([row]);
      }
      if (method === "POST") {
        state.site = siteRow();
        return route.fulfill(json(one ? { id: SITE } : [{ id: SITE }], 201));
      }
      if (method === "PATCH") {
        const patch = request.postDataJSON() as { subdomain?: string };
        if (patch.subdomain && state.taken.includes(patch.subdomain)) {
          return route.fulfill(json({ code: "23505", message: "duplicate key" }, 409));
        }
        if (state.site) state.site = { ...state.site, ...patch };
        return route.fulfill({ status: 204, body: "" });
      }
    }
    if (table === "site_configs") {
      if (method === "GET") return answer([{ config: state.config ?? null }]);
      if (method === "POST" || method === "PATCH") {
        const body = request.postDataJSON() as {
          draft?: Record<string, unknown>;
          completed?: string[];
        };
        state.draft = body.draft ?? state.draft;
        state.completed = body.completed ?? state.completed;
        if (method === "PATCH")
          state.saved.push({ draft: state.draft, completed: state.completed });
        return route.fulfill({ status: method === "POST" ? 201 : 204, body: "" });
      }
    }
    // E43: the publication payment and the withdrawal, read with the owner's session.
    if (table === "payments" && method === "GET") {
      // E50: the checkout reads its pending payment by id: the plan and the amount.
      const pending = planIds.find((plan) => idFilter === `eq.${paymentIdOf(plan)}`);
      if (pending) {
        return answer([
          {
            plan: pending,
            amount_cents: planAmountCents(pending),
            status: "pending",
            provider: "stub",
            method: null,
            expires_at: null,
            failure_reason: null,
            ...state.paymentRow,
          },
        ]);
      }
      return answer(state.payments ?? []);
    }
    if (table === "refund_requests" && method === "GET") return answer(state.refunds ?? []);
    if (table === "site_courtesies" && method === "GET") {
      return answer(state.courtesy ? [{ site_id: SITE }] : []);
    }
    if (table === "site_events" && method === "GET") return answer(state.events);
    if (table === "jobs" && method === "GET") return answer(state.job ? [state.job] : []);
    if (table === "site_directions" && method === "GET") {
      return answer(state.directions.filter((d) => !idFilter || idFilter === `eq.${d.id}`));
    }
    if (table === "assets") {
      if (method === "POST") {
        const id = `5a1b2c3d-4e5f-4a6b-8c7d-${String(state.uploads.length).padStart(12, "0")}`;
        return route.fulfill(json(one ? { id } : [{ id }], 201));
      }
      if (method === "GET") {
        const ids = (url.searchParams.get("id") ?? "").replace(/^in\.\(|\)$/g, "").split(",");
        const rows = ids.filter(Boolean).map((id, index) => ({
          id: id.replace(/^eq\./, ""),
          storage_path: state.uploads[index] ?? "x.webp",
          bucket: "site-uploads",
        }));
        return answer(rows);
      }
      if (method === "DELETE") return route.fulfill({ status: 204, body: "" });
    }
    return route.fulfill(json(method === "GET" ? [] : null, method === "POST" ? 201 : 200));
  });

  await context.route(`${SUPABASE}/storage/v1/object/**`, (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace("/storage/v1/object/", "");
    if (path.startsWith("sign/")) {
      if (request.method() === "POST") {
        return route.fulfill(json({ signedURL: `/object/${path}?token=t` }));
      }
      return route.fulfill({ status: 200, contentType: "image/jpeg", body: photoBytes });
    }
    if (request.method() === "DELETE") {
      const body = request.postDataJSON() as { prefixes?: string[] };
      state.removed.push(...(body.prefixes ?? []));
      return route.fulfill(json([]));
    }
    const file = path.replace(/^site-uploads\//, "");
    state.uploads.push(file);
    return route.fulfill(json({ Key: path, Id: "1" }));
  });

  // The platform's route handlers.
  await context.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    state.api.push(url.pathname);
    if (url.pathname.startsWith("/api/admin/")) return answerAdmin(route, url, state, json);
    if (url.pathname === "/api/jobs/start") {
      return route.fulfill(json({ started: state.jobStarts === true }));
    }
    // E24: creating a site, a round of directions and discarding go through the server, which
    // applies the limits in the database.
    if (url.pathname === "/api/sites" && route.request().method() === "POST") {
      if (state.openSiteId) {
        return route.fulfill(
          json(
            {
              error:
                "Termine e publique o site que está em andamento para criar outro. Ou descarte-o.",
              siteId: state.openSiteId,
            },
            409,
          ),
        );
      }
      state.site = siteRow();
      return route.fulfill(json({ id: SITE }, 201));
    }
    if (url.pathname.endsWith("/directions") && route.request().method() === "POST") {
      // E41: the body carries what the client did not like, when they said.
      const sent = (route.request().postDataJSON() ?? {}) as Record<string, unknown>;
      state.rpc.push({
        name: "request_directions",
        body: { p_site_id: SITE, ...(sent.feedback ? { feedback: sent.feedback } : {}) },
      });
      if (state.aiCeiling) return route.fulfill(json({ error: state.aiCeiling }, 429));
      if (state.quota.availableAt) {
        return route.fulfill(
          json({ error: "Você já usou os refazeres grátis. Tente de novo mais tarde." }, 429),
        );
      }
      state.quota = { ...state.quota, used: state.quota.used + 1 };
      setStatus("generating_directions");
      event("directions_requested", "Respostas recebidas. Estamos criando as 3 direções.");
      return route.fulfill(json({ used: state.quota.used, free: state.quota.free }));
    }
    if (/\/api\/sites\/[^/]+\/managed-domain/.test(url.pathname))
      return answerManaged(route, url, state, json);
    // E43: the withdrawal, as the route handler answers after server_withdraw.
    if (
      url.pathname.endsWith("/withdraw") &&
      !url.pathname.endsWith("/renewal/withdraw") &&
      route.request().method() === "POST" &&
      state.site
    ) {
      const body = (route.request().postDataJSON() ?? {}) as { confirm?: boolean };
      if (body.confirm !== true) return route.fulfill(json({ error: "Confirme." }, 400));
      const paid = state.payments?.[0];
      const open = paid?.paid_at && Date.now() - new Date(paid.paid_at).getTime() < 7 * 86_400_000;
      if (!paid || !open) {
        return route.fulfill(
          json(
            {
              error:
                "O prazo para desistir com devolução do valor (7 dias depois do pagamento) já terminou.",
            },
            409,
          ),
        );
      }
      const requestedAt = new Date().toISOString();
      state.refunds = [
        {
          id: "r0000000-0000-4000-8000-000000000001",
          amount_cents: paid.amount_cents,
          status: "requested",
          requested_at: requestedAt,
          resolved_at: null,
        },
      ];
      const due = new Date(Date.now() + 7 * 86_400_000).toISOString();
      state.site = {
        ...state.site,
        status: state.site.status === "suspended" ? "suspended" : "offline",
        offline_by: state.site.offline_by ?? "owner",
        delete_after: state.site.delete_after ?? due,
        deletion_by: state.site.deletion_by ?? "owner",
      };
      state.takedowns = [...(state.takedowns ?? []), { action: "withdraw", body }];
      return route.fulfill(
        json({
          requestId: "r0000000-0000-4000-8000-000000000001",
          requestedAt,
          amountCents: paid.amount_cents,
          status: "requested",
          deleteAfter: state.site.delete_after,
          hosting: "synced",
        }),
      );
    }
    // E42: "Gerenciar o site", as the route handlers answer after the database functions.
    const takedown = url.pathname.match(
      /\/api\/sites\/[^/]+\/(offline|online|deletion|deletion\/cancel)$/,
    );
    if (takedown && route.request().method() === "POST" && state.site) {
      const body = (route.request().postDataJSON() ?? {}) as {
        confirm?: boolean;
        address?: string;
      };
      if (body.confirm !== true) return route.fulfill(json({ error: "Confirme." }, 400));
      const site = state.site;
      const action = takedown[1] ?? "";
      if (action === "offline") {
        state.site = { ...site, status: "offline", offline_by: "owner" };
      } else if (action === "online") {
        if (site.offline_by !== "owner") {
          return route.fulfill(json({ error: "Quem tirou o site do ar foi a equipe." }, 409));
        }
        state.site = { ...site, status: "live", offline_by: null };
      } else if (action === "deletion") {
        if (body.address !== site.subdomain) {
          return route.fulfill(
            json(
              { error: "O endereço digitado não confere. Digite exatamente o endereço do site." },
              400,
            ),
          );
        }
        const due = new Date(Date.now() + 7 * 86_400_000).toISOString();
        state.site = {
          ...site,
          status: "offline",
          offline_by: site.status === "offline" ? site.offline_by : "owner",
          delete_after: due,
          deletion_by: "owner",
        };
      } else {
        state.site = { ...site, delete_after: null, deletion_by: null };
      }
      state.takedowns = [...(state.takedowns ?? []), { action, body }];
      return route.fulfill(
        json({
          status: state.site.status,
          changed: true,
          deleteAfter: state.site.delete_after ?? null,
        }),
      );
    }
    if (url.pathname.endsWith("/discard") && route.request().method() === "POST") {
      const body = (route.request().postDataJSON() ?? {}) as { confirm?: boolean };
      if (body.confirm !== true) return route.fulfill(json({ error: "Confirme." }, 400));
      state.discarded = true;
      state.site = null;
      return route.fulfill(json({ removed: true }));
    }
    if (url.pathname.endsWith("/renders")) {
      const urls: Record<string, string> = {};
      for (const direction of state.directions) {
        for (const shot of direction.screenshots)
          urls[shot] = `${SUPABASE}/storage/v1/object/sign/site-renders/${shot}`;
      }
      return route.fulfill(json(urls));
    }
    if (url.pathname.endsWith("/approve")) {
      // E67: the team publishes at once, as the server does for its own sites.
      if (state.admin) {
        state.courtesy = true;
        setStatus("publishing", { subdomain: state.site?.subdomain ?? null });
        return route.fulfill(json({ published: true }));
      }
      // E50: one pending payment per plan, its amount computed from the plan (as the server).
      const plan = ((route.request().postDataJSON() ?? {}) as { plan?: string }).plan;
      if (!isPlanId(plan)) return route.fulfill(json({ error: "Escolha um plano." }, 400));
      const { newLook } = (route.request().postDataJSON() ?? {}) as { newLook?: boolean };
      state.approvedPlans = [...(state.approvedPlans ?? []), plan];
      if (newLook) state.acceptedNewLook = true;
      return route.fulfill(json({ paymentId: paymentIdOf(plan) }));
    }
    if (url.pathname.endsWith("/export")) {
      return route.fulfill(
        json({
          url: `https://previa.sites.localhost/_export/${state.site?.subdomain}?exp=1&sig=ab`,
        }),
      );
    }
    if (url.pathname.endsWith("/renewal/checkout") && route.request().method() === "POST") {
      return state.renewalCheckoutUrl
        ? route.fulfill(json({ url: state.renewalCheckoutUrl }))
        : route.fulfill(json({ error: "Este site não pode ser renovado agora." }, 409));
    }
    // E55: withdrawing from the renewal turns its block into "requested", as the server would.
    if (url.pathname.endsWith("/renewal/withdraw") && route.request().method() === "POST") {
      const withdrawal = state.renewal?.withdrawal as { amountCents?: number } | undefined;
      if (!state.renewal || !withdrawal) {
        return route.fulfill(json({ error: "O prazo de 7 dias para desistir já passou." }, 409));
      }
      const requestedAt = "2026-12-08T12:00:00.000Z";
      state.renewal = {
        ...state.renewal,
        withdrawal: { state: "requested", requestedAt, amountCents: withdrawal.amountCents },
      };
      return route.fulfill(
        json({
          requestId: "r1",
          requestedAt,
          amountCents: withdrawal.amountCents,
          status: "requested",
        }),
      );
    }
    if (url.pathname.endsWith("/renewal")) {
      return state.renewal
        ? route.fulfill(json(state.renewal))
        : route.fulfill(json({ error: "Site não encontrado." }, 404));
    }
    if (url.pathname.startsWith("/api/payments/") && url.pathname.endsWith("/checkout")) {
      return state.checkoutUrl
        ? route.fulfill(json({ url: state.checkoutUrl }))
        : route.fulfill(json({ error: "Já existe um Pix gerado para este pagamento." }, 409));
    }
    if (url.pathname.startsWith("/api/payments/") && url.pathname.endsWith("/pix")) {
      return state.pixUrl
        ? route.fulfill(json({ url: state.pixUrl }))
        : route.fulfill(json({ error: "Não há um Pix aguardando para este pagamento." }, 409));
    }
    if (url.pathname.endsWith("/confirm-stub")) {
      setStatus("publishing");
      event("payment_confirmed", "Pagamento confirmado.");
      return route.fulfill(json({ siteId: SITE }));
    }
    return route.fulfill(json({ error: "not found" }, 404));
  });
  return state;
}

/** A signed-in person with a site, its draft and progress. */
export async function withSite(
  context: BrowserContext,
  initial: Partial<FakeState> = {},
): Promise<FakeState> {
  const user = await signIn(context);
  return fakeSupabase(context, user, { site: siteRow(), ...initial });
}

export const threeDirections: FakeDirection[] = (
  ["fiel-a-marca", "evolucao", "contraste"] as const
).map((direction, index) => ({
  id: `d0000000-0000-4000-8000-00000000000${index}`,
  round: 0,
  direction,
  identity: {
    personality: "artesanal",
    palette: {
      background: "#FFFAF2",
      surface: "#FFFFFF",
      text: "#1F1A14",
      textMuted: "#5C5148",
      primary: ["#B45309", "#1F5130", "#3B2C5E"][index] as string,
      onPrimary: "#FFFFFF",
      accent: "#7C2D12",
    },
    fontPair: "fraunces-inter",
    heroVariant: "split",
  },
  source: index === 2 ? "engine" : "ai",
  screenshots: [`${SITE}/0/${direction}-1280.png`, `${SITE}/0/${direction}-390.png`],
}));

type Json = (
  body: unknown,
  status?: number,
) => { status: number; contentType: string; body: string };

/** The admin route handlers, answered from the fake's state (the real ones check is_admin). */
function answerAdmin(route: Route, url: URL, state: FakeState, json: Json) {
  if (!state.admin) return route.fulfill(json({ error: "Esta área é só para a equipe." }, 403));
  const request = route.request();
  if (request.method() === "GET") state.adminGets.push(`${url.pathname}${url.search}`);
  if (request.method() === "POST") {
    const body = (request.postDataJSON() ?? {}) as Record<string, unknown>;
    state.adminPosts.push({ path: url.pathname, body });
    if (url.pathname === "/api/admin/costs") {
      const typed = { ...body, fromMonth: "2026-12-01" } as FixedCost;
      state.fixedCosts = [
        ...(state.fixedCosts ?? []).filter((row) => row.service !== typed.service),
        typed,
      ];
      return route.fulfill(json({ ok: true }));
    }
    if (url.pathname === "/api/admin/system") {
      state.system ??= { paused: false, reason: null };
      if (
        body.action === "pause" &&
        (String(body.reason ?? "").trim().length < 3 || !body.confirm)
      ) {
        return route.fulfill(json({ error: "Pedido inválido." }, 400));
      }
      const paused = body.action === "pause";
      const changed = state.system.paused !== paused;
      state.system.paused = paused;
      state.system.reason = paused ? String(body.reason) : null;
      return route.fulfill(json({ paused, changed, started: !paused && changed ? 2 : 0 }));
    }
    if (url.pathname === "/api/admin/services/refresh") {
      const status = state.servicesRefresh ?? 200;
      return route.fulfill(
        status === 200
          ? json({ saved: 9, missing: [], failed: [] })
          : json({ error: "too_soon" }, status),
      );
    }
    if (url.pathname === "/api/admin/domains") {
      // E51 part 4: the team's actions on a domain order.
      state.domainOrders ??= structuredClone(fakeDomainOrders);
      const order = state.domainOrders.find((row) => row.id === body.id);
      if (!order) return route.fulfill(json({ error: "Não encontrado." }, 404));
      if (body.action === "resolve") order.alert = null;
      if (body.action === "verified") order.verification = "verified";
      return route.fulfill(json({ order }));
    }
    if (url.pathname === "/api/admin/sites/all") {
      if (state.allSitesFail)
        return route.fulfill(json({ error: "Serviço indisponível. Tente de novo." }, 500));
      const business = (state.draft.business ?? {}) as Record<string, string>;
      const site = state.site;
      const all =
        state.allSites ??
        (site
          ? [
              {
                id: site.id,
                name: business.name ?? null,
                ownerEmail: USER.email,
                status: site.status,
                offlineBy: null,
                deleteAfter: null,
                since: site.updated_at,
                sinceEstimated: true,
                plan: null,
                refunded: false,
                subdomain: site.subdomain,
                domain: null,
                updatedAt: site.updated_at,
              },
            ]
          : []);
      const q = String(body.q ?? "").toLowerCase();
      const found = all.filter((row) =>
        [row.name, row.ownerEmail, row.subdomain].some((value) =>
          String(value ?? "")
            .toLowerCase()
            .includes(q),
        ),
      );
      const counts: Record<string, number> = {};
      for (const row of found) {
        const status = String(row.status);
        counts[status] = (counts[status] ?? 0) + 1;
      }
      const rows = found.filter((row) => !body.status || row.status === body.status);
      return route.fulfill(
        json({
          rows,
          total: rows.length,
          all: found.length,
          counts,
          page: 0,
          pageSize: 20,
          truncated: false,
          unreadable: state.sitesUnreadable ?? [],
        }),
      );
    }
    if (url.pathname === "/api/admin/search") {
      // E52: the global search, from the one site and one account the fake knows.
      const q = String(body.q ?? "")
        .trim()
        .toLowerCase();
      const business = (state.draft.business ?? {}) as Record<string, string>;
      const results: Record<string, unknown>[] = [];
      if (q.length >= 2 && state.site) {
        const name = business.name ?? "";
        if (name.toLowerCase().includes(q) || (state.site.subdomain ?? "").includes(q)) {
          results.push({
            group: "site",
            id: state.site.id,
            title: name || state.site.subdomain,
            detail: `${state.site.subdomain} · Em revisão`,
            href: `/admin/sites/${state.site.id}`,
          });
        }
      }
      if (q.length >= 2 && "cliente@exemplo.com".includes(q)) {
        results.push({
          group: "account",
          id: "u1",
          title: "cliente@exemplo.com",
          detail: "1 site pago",
          href: "/admin/contas/u1",
        });
      }
      return route.fulfill(json({ results, unreadable: [] }));
    }
    if (url.pathname === "/api/admin/limits") {
      const note = String(body.note ?? "").trim();
      if (note.length < 3) return route.fulfill(json({ error: "Escreva o motivo." }, 400));
      return route.fulfill(json({ ok: true }));
    }
    if (url.pathname.endsWith("/release") && state.site) {
      // E46: the review's hold is lifted; the preview job runs.
      if (body.confirm !== true) return route.fulfill(json({ error: "Pedido inválido." }, 400));
      state.site = { ...state.site, status: "building", status_message: null };
      state.release = { available: false, reason: "wrong_status" };
      return route.fulfill(json({ jobId: "job-release", started: true, status: "building" }));
    }
    if (url.pathname.endsWith("/retry") && state.site) {
      // E39: the step runs again; the site leaves needs_attention.
      if (body.confirm !== true) return route.fulfill(json({ error: "Pedido inválido." }, 400));
      state.site = { ...state.site, status: "building", status_message: null };
      return route.fulfill(json({ jobId: "job-retry", started: true, status: "building" }));
    }
    if (url.pathname.endsWith("/decide") && state.site) {
      // E53 PR 4: the team refunds on Stripe (the server reads the payment; nothing reaches Stripe).
      if (body.action === "refund_stripe") {
        const answer = state.stripeRefund ?? { state: "succeeded" };
        if ("error" in answer) {
          return route.fulfill(json({ error: answer.error }, answer.status));
        }
        state.refunds = (state.refunds ?? []).map((refund) =>
          refund.id === body.requestId
            ? {
                ...refund,
                status: "refunded" as const,
                resolved_at: new Date().toISOString(),
                note:
                  answer.state === "succeeded"
                    ? "Reembolso na Stripe: re_test_e2e"
                    : "Reembolso na Stripe: re_test_e2e (em processamento)",
              }
            : refund,
        );
        return route.fulfill(json({ status: "refunded", state: answer.state, changed: true }));
      }
      // E43: the team records the refund it made at the payment provider.
      if (body.action === "refund_done") {
        state.refunds = (state.refunds ?? []).map((refund) =>
          refund.id === body.requestId
            ? {
                ...refund,
                status: "refunded" as const,
                resolved_at: new Date().toISOString(),
                note: (body.note as string) || null,
              }
            : refund,
        );
        return route.fulfill(
          json({ requestId: body.requestId, status: "refunded", changed: true }),
        );
      }
      // E42: "Retirada do ar", as the route handler answers after the database functions.
      const site = state.site;
      const note = String(body.note ?? "").trim();
      const takedown = [
        "take_offline",
        "restore_online",
        "schedule_deletion",
        "cancel_deletion",
        "delete_now",
      ].includes(String(body.action));
      if (takedown) {
        if (note.length < 3) {
          return route.fulfill(json({ error: "Escreva o motivo: o registro precisa dele." }, 400));
        }
        const log = (action: string, extra: Record<string, unknown> = {}) => {
          state.takedownLog = [
            {
              action,
              actor: "admin",
              reason: (body.reason as string) ?? null,
              note,
              delete_after: null,
              created_at: new Date().toISOString(),
              ...extra,
            },
            ...(state.takedownLog ?? []),
          ];
        };
        if (body.action === "take_offline") {
          state.site = {
            ...site,
            status: "offline",
            offline_by: "admin",
            offline_public_reason: body.public === true ? note : null,
          };
          log("take_offline");
        } else if (body.action === "restore_online") {
          state.site = { ...site, status: "live", offline_by: null, offline_public_reason: null };
          log("restore_online");
        } else if (body.action === "schedule_deletion") {
          const due = new Date(Date.now() + Number(body.days ?? 7) * 86_400_000).toISOString();
          state.site = {
            ...site,
            status: "offline",
            offline_by: site.status === "offline" ? site.offline_by : "admin",
            delete_after: due,
            deletion_by: "admin",
          };
          log("schedule_deletion", { delete_after: due });
        } else if (body.action === "cancel_deletion") {
          state.site = { ...site, delete_after: null, deletion_by: null };
          log("cancel_deletion");
        } else {
          if (body.address !== site.subdomain) {
            return route.fulfill(
              json(
                { error: "O endereço digitado não confere. Digite exatamente o endereço do site." },
                400,
              ),
            );
          }
          state.site = null;
          return route.fulfill(json({ status: "deleted" }));
        }
        return route.fulfill(json({ status: state.site.status, changed: true, hosting: "synced" }));
      }
      const next: Record<string, string> = {
        request_changes: "building",
        suspend: "suspended",
        unsuspend: "awaiting_approval",
      };
      if ((body.action === "request_changes" || body.action === "suspend") && !body.note) {
        return route.fulfill(
          json({ error: "Escreva o motivo: o cliente e o registro precisam dele." }, 400),
        );
      }
      state.site = { ...state.site, status: next[String(body.action)] ?? state.site.status };
      return route.fulfill(json({ status: state.site.status }));
    }
    return route.fulfill(json({ ok: true }));
  }
  if (url.pathname === "/api/admin/today") {
    if (state.today) return route.fulfill(json(state.today));
    const business = (state.draft.business ?? {}) as Record<string, string>;
    const site = state.site;
    const items =
      site?.status === "needs_attention"
        ? [
            {
              kind: "failed",
              id: `failed-${site.id}`,
              title: business.name ?? "Site sem nome",
              context: "Montar o site: o modelo não respondeu a tempo.",
              since: site.updated_at,
              severity: "urgent",
              href: `/admin/sites/${site.id}`,
              actions: [{ kind: "retry_site", id: site.id }],
            },
          ]
        : [];
    return route.fulfill(json({ items, unreadable: [] }));
  }
  if (url.pathname === "/api/admin/queue") {
    const business = (state.draft.business ?? {}) as Record<string, string>;
    return route.fulfill(
      json(
        state.site
          ? [
              {
                id: state.site.id,
                status: state.site.status,
                statusMessage: state.site.status_message,
                subdomain: state.site.subdomain,
                updatedAt: state.site.updated_at,
                name: business.name ?? null,
                category: business.category ?? null,
                city: business.city ?? null,
                state: business.state ?? null,
                review: "changesNeeded",
                costUsd: 0.42,
                rounds: 2,
                failure: state.failure ?? null,
              },
            ]
          : [],
      ),
    );
  }
  if (url.pathname === "/api/admin/sites/pipeline") {
    // E52: the site in production, or failed, as the route handler shapes it.
    if (state.pipeline) return route.fulfill(json(state.pipeline));
    const business = (state.draft.business ?? {}) as Record<string, string>;
    const site = state.site;
    const view = url.searchParams.get("view");
    const failed = site && ["needs_attention", "failed"].includes(site.status);
    const rows =
      site && (view === "attention" ? failed : site.status !== "live" && !failed)
        ? [
            {
              id: site.id,
              subdomain: site.subdomain,
              name: business.name ?? null,
              status: site.status,
              since: site.updated_at,
              sinceEstimated: true,
              band: "ok",
              aiCostUsd: 0.42,
              rounds: 2,
              lastFailure: failed
                ? {
                    step: "Montar o site",
                    summary: "O modelo não respondeu a tempo.",
                    at: site.updated_at,
                  }
                : null,
              ownerEmail: USER.email,
              canRetry: Boolean(failed),
            },
          ]
        : [];
    return route.fulfill(json({ rows, unreadable: [] }));
  }
  if (url.pathname.startsWith("/api/admin/sites/") && state.site) {
    return route.fulfill(
      json({
        site: state.site,
        draft: state.draft,
        ownerEmail: USER.email,
        direction: { direction: "evolucao", composition_key: "c0ffee00c0ffee00", source: "ai" },
        screenshots: [],
        reports: [
          state.adminReport ?? {
            status: "changesNeeded",
            created_at: "2026-10-29T10:00:00Z",
            report: {
              findings: [
                {
                  check: "agent:repetition",
                  severity: "medium",
                  where: "hero",
                  message: "O título repete o nome do negócio.",
                },
              ],
            },
          },
        ],
        events: state.events,
        decisions: [],
        payments: [],
        jobs: state.adminJobs ?? [],
        takedowns: state.takedownLog ?? [],
        refunds: state.refunds ?? [],
        deleteBlockers: state.deleteBlockers ?? { job: false, payment: false },
        retry:
          state.site.status === "needs_attention"
            ? { available: true, step: "Montar o site", used: 0, limit: 3 }
            : { available: false, reason: "wrong_status", used: 0, limit: 3 },
        release: state.release ?? { available: false, reason: "no_report" },
      }),
    );
  }
  if (url.pathname === "/api/admin/sites") {
    // E42: the published sites, with the filter applied like the route handler does.
    const filter = url.searchParams.get("filter") ?? "";
    const q = (url.searchParams.get("q") ?? "").toLowerCase();
    const business = (state.draft.business ?? {}) as Record<string, string>;
    const all = (state.adminSites ?? (state.site ? [state.site] : [])).map((site) => ({
      id: site.id,
      subdomain: site.subdomain,
      name: business.name ?? null,
      status: site.status,
      offlineBy: site.offline_by ?? null,
      deleteAfter: site.delete_after ?? null,
      deletionBy: site.deletion_by ?? null,
      deletionAttempts: 0,
      deletionError: null,
      publishedAt: "2026-11-01T12:00:00Z",
      plan: "completo",
      ownerEmail: USER.email,
      domain: { host: "www.padariadoze.com.br", state: "active", source: "connected" },
      version: 3,
      lastDeployAt: "2026-12-01T15:30:00Z",
    }));
    const rows = all.filter(
      (row) =>
        (filter === "" ||
          (filter === "live" && ["live", "grace"].includes(row.status)) ||
          (filter === "offline" && row.status === "offline" && !row.deleteAfter) ||
          (filter === "scheduled" && row.deleteAfter)) &&
        (!q || (row.subdomain ?? "").includes(q)),
    );
    return route.fulfill(
      json({
        rows,
        total: rows.length,
        scheduled: all.filter((row) => row.deleteAfter).length,
        openRefunds: (state.refunds ?? [])
          .filter((refund) => refund.status === "requested")
          .map((refund) => ({
            id: refund.id,
            site_id: state.site?.id ?? null,
            subdomain: state.site?.subdomain ?? null,
            amount_cents: refund.amount_cents,
            requested_at: refund.requested_at,
          })),
        unreadable: state.sitesUnreadable ?? [],
        page: 0,
        pageSize: 20,
      }),
    );
  }
  if (url.pathname === "/api/admin/overview") return route.fulfill(json(overviewFor(state)));
  if (url.pathname === "/api/admin/costs") return route.fulfill(json(costsFor(state)));
  if (url.pathname === "/api/admin/system") {
    return route.fulfill(json(systemFor(state)));
  }
  if (url.pathname === "/api/admin/trends") {
    if (state.trendsFail) return route.fulfill(json({ error: "Indisponível." }, 503));
    const period = url.searchParams.get("periodo") ?? "dia";
    return route.fulfill(json((state.trends ?? sampleTrends)(period)));
  }
  if (url.pathname === "/api/admin/analytics") {
    if (!state.analytics) return route.fulfill(json({ error: "Indisponível." }, 503));
    const period = parsePeriod(url.searchParams.get("periodo"));
    return route.fulfill(
      json({
        ...analyticsOf(state.analytics, period, "2027-01-10"),
        siteVisitsState: state.siteVisitsState ?? "ok",
      }),
    );
  }
  if (url.pathname === "/api/admin/services") {
    return route.fulfill(json(state.services ?? emptyServices()));
  }
  if (url.pathname === "/api/admin/domains") {
    state.domainOrders ??= structuredClone(fakeDomainOrders);
    const orders = state.domainOrders;
    return route.fulfill(
      json({
        orders,
        costs: {
          registeredLast30: 2,
          costLast30Usd: 18.5,
          renewedLast30: 0,
          active: 1,
          yearlyRenewalUsd: 8.5,
          alerts: orders.filter((row) => row.alert).length,
        },
        lifecycle: {
          registerWhen: "payment",
          renewDaysBefore: 45,
          unpaidNoticeDays: [60, 30, 7],
          unpaidGraceDays: 30,
        },
      }),
    );
  }
  if (url.pathname === "/api/admin/accounts") return route.fulfill(json(accountsFor(url)));
  if (url.pathname.startsWith("/api/admin/accounts/")) {
    const account = fakeAccounts.find((row) => url.pathname.endsWith(row.userId));
    if (!account) return route.fulfill(json({ error: "Conta não encontrada." }, 404));
    return route.fulfill(
      json({
        ...account,
        lastSignInAt: "2026-11-01T12:00:00Z",
        allowedOpenSites: 1,
        slotGrant: null,
        sites: [
          {
            siteId: SITE,
            name: "Padaria do Zé",
            status: "awaiting_direction_choice",
            paid: false,
            costUsd: account.costUsd,
            rounds: 3,
            freeRounds: 3,
            nextRoundAt: "2026-11-03T18:40:00Z",
            deletesAt: "2026-12-01T12:00:00Z",
          },
        ],
        events: [],
      }),
    );
  }
  if (url.pathname === "/api/admin/limits") {
    return route.fulfill(
      json({
        database: {
          freeDirectionRounds: 3,
          extraRoundWaitSeconds: 3600,
          openSitesPerAccount: 1,
          idleDays: 30,
          syncedAt: "2026-11-03T12:00:00Z",
          deletingWithin7Days: 1,
          slotGrants: 0,
        },
        config: {
          freeDirectionRounds: 3,
          extraRoundWaitMinutes: 60,
          openSitesPerAccount: 1,
          idleDaysBeforeDeletion: 30,
          deletionWarningDays: [7, 1],
          domainsIncluded: 100,
          domainsAlertAt: 80,
        },
        budget: BUDGET,
        domains: { active: 80, waiting: 3, failed: 1, inUse: 84 },
        upcoming: [{ siteId: SITE, status: "draft", deadline: "2026-11-08T12:00:00Z" }],
      }),
    );
  }
  if (url.pathname === "/api/admin/catalog/pieces") {
    // E56 PR 6b: one piece in the bank, active.
    return route.fulfill(
      json({
        pieces: [
          {
            fingerprint: "0a1b2c3d4e5f6a7b",
            motif: "espiral",
            personality: "moderno",
            model: "simulated",
            promptVersion: "assets-2026-12-10.1",
            status: "active",
            createdAt: "2026-12-10T10:00:00Z",
            piece: {
              fingerprint: "0a1b2c3d4e5f6a7b",
              motif: "espiral",
              viewBox: "0 0 100 100",
              parts: [
                { kind: "fill", d: "M50 15L60 40L85 50L60 60L50 85L40 60L15 50L40 40Z" },
                { kind: "stroke", d: "M20 50A30 30 0 1 1 80 50", strokeWidth: 3 },
              ],
            },
          },
        ],
      }),
    );
  }
  if (url.pathname === "/api/admin/catalog") {
    const metrics = {
      suggested: 6,
      chosen: 2,
      approved: 1,
      changeRequests: 1,
      findings: { low: 1, medium: 1, high: 0 },
      decisions: 2,
      reviewHours: 1.5,
    };
    return route.fulfill(
      json({
        metrics: {
          compositions: [{ key: "c0ffee00c0ffee00", ...metrics }],
          variants: [{ id: "hero-feast", ...metrics }],
        },
        weights: [{ kind: "variant", ref: "hero-feast", state: "recommended" }],
        requests: [],
      }),
    );
  }
  return route.fulfill(json({ error: "not found" }, 404));
}

const BUDGET = {
  maxPerAccountUsd: 10,
  roundsPerSitePerDay: 20,
  roundsPerAccountPerDay: 40,
  usdToBrl: 5.5,
};

/** Accounts of the panel's fake, for search, filters and the detail page (E24). */
export const fakeAccounts = [
  {
    userId: "a0000000-0000-4000-8000-000000000001",
    email: "ze@padariadoze.com.br",
    name: "Zé da Padaria",
    createdAt: "2026-10-21T10:00:00Z",
    confirmed: true,
    openSites: 1,
    paidSites: 0,
    atLimit: true,
    costUsd: 1.5,
  },
  {
    userId: "a0000000-0000-4000-8000-000000000002",
    email: "ana@bolosdaana.com.br",
    name: "Ana",
    createdAt: "2026-10-25T10:00:00Z",
    confirmed: false,
    openSites: 0,
    paidSites: 1,
    atLimit: false,
    costUsd: 0.2,
  },
];

function accountsFor(url: URL) {
  const q = (url.searchParams.get("q") ?? "").toLowerCase();
  const filter = url.searchParams.get("filter") ?? "";
  const rows = fakeAccounts.filter(
    (row) =>
      (!q || row.email.includes(q) || row.name.toLowerCase().includes(q)) &&
      (filter !== "confirmed" || row.confirmed) &&
      (filter !== "open" || row.openSites > 0) &&
      (filter !== "paid" || row.paidSites > 0) &&
      (filter !== "limit" || row.atLimit),
  );
  return { total: rows.length, rows, page: 0, pageSize: 25 };
}

function overviewFor(state: FakeState) {
  const spent = state.spentUsd ?? 0;
  const empty = spent === 0;
  const funnel = empty
    ? { created: 0, directions: 0, chosen: 0, built: 0, approved: 0, paid: 0, live: 0 }
    : { created: 4, directions: 3, chosen: 2, built: 1, approved: 1, paid: 1, live: 1 };
  const period = {
    accounts: empty ? 0 : 3,
    confirmed: empty ? 0 : 2,
    funnel,
    costUsd: empty ? 0 : 1.7,
    aiCalls: empty ? 0 : 5,
    paidSites: empty ? 0 : 1,
    costPerSite: empty ? null : 0.425,
    costPerPaidSite: empty ? null : 1.7,
  };
  return {
    overview: {
      "7": period,
      "30": period,
      all: period,
      abandoned: empty ? {} : { "1": 1 },
      today: { day: "2026-11-03", spentUsd: spent },
    },
    budget: BUDGET,
    ...(state.generation ? { generation: state.generation } : {}),
    // E44: the bot check, as captchaDiagnosis() reports it.
    ...(state.captcha ? { captcha: state.captcha } : {}),
    // E39: sites that need attention, with the short failure line.
    failures:
      state.site?.status === "needs_attention"
        ? [
            {
              siteId: state.site.id,
              name: ((state.draft.business ?? {}) as { name?: string }).name ?? null,
              updatedAt: state.site.updated_at,
              failure: state.failure ?? null,
            },
          ]
        : [],
  };
}

function costsFor(state: FakeState) {
  const empty = (state.spentUsd ?? 0) === 0;
  return {
    costs: {
      byDay: empty ? [] : [{ day: "2026-11-03", usd: 1.7, calls: 5 }],
      byTask: empty
        ? []
        : [
            { task: "directions", usd: 1, calls: 2 },
            { task: "copy", usd: 0.7, calls: 3 },
          ],
      byTaskModel: empty
        ? []
        : [
            {
              task: "directions",
              model: "claude-opus-5-5",
              usd: 1,
              calls: 2,
              cacheReadTokens: 500_000,
            },
            { task: "copy", model: "claude-sonnet-5-5", usd: 0.7, calls: 3, cacheReadTokens: 0 },
          ],
      last7Usd: empty ? 0 : 1.4,
      byModel: empty
        ? []
        : [
            { model: "claude-opus-5-5", usd: 1, calls: 2, inputTokens: 9000, outputTokens: 4000 },
            {
              model: "claude-sonnet-5-5",
              usd: 0.7,
              calls: 3,
              inputTokens: 5000,
              outputTokens: 900,
            },
          ],
      topSites: empty
        ? []
        : [
            { siteId: SITE, name: "Padaria do Zé", status: "live", usd: 1 },
            { siteId: "b", name: "Bolos da Ana", status: "draft", usd: 0.5 },
          ],
      topAccounts: [],
      perSite: {
        sites: empty ? 0 : 2,
        average: empty ? null : (state.averagePerSiteUsd ?? 0.75),
        median: empty ? null : 0.75,
        paidUsd: empty ? 0 : 1,
        unpaidUsd: empty ? 0 : 0.5,
        paidSites: empty ? 0 : 1,
        unpaidSites: empty ? 0 : 1,
      },
      removedUsd: 0,
      jobs: [],
    },
    budget: BUDGET,
    month: state.monthUnread ? null : monthFor(state),
  };
}

/** The month as the route answers it, worked out by the same pure rules. */
function monthFor(state: FakeState) {
  const spent = state.spentUsd ?? 0;
  const days = spent === 0 ? [] : buckets("dia", "2026-12-20");
  return {
    ...spendingOf({
      today: "2026-12-20",
      rate: 5.5,
      ai: { monthUsd: spent, previousUsd: 1, last7Usd: spent && 1.4, firstDay: "2026-11-03" },
      usage: [],
      usageRead: true,
      fixed: state.fixedCosts ?? [],
      stripe: state.monthRevenue ? { feesBrl: 11, previousFeesBrl: 0 } : null,
      revenue: state.monthRevenue ?? null,
    }),
    unreadable: [],
    byDayTask: days.flatMap(({ key }, index) =>
      index % 4 === 3
        ? []
        : [
            { day: key, task: "directions", usd: 0.3 + (index % 5) * 0.12 },
            { day: key, task: "copy", usd: 0.12 + (index % 3) * 0.05 },
            { day: key, task: "critic_final", usd: 0.08 },
            { day: key, task: "classify", usd: 0.05 },
          ],
    ),
    accounts:
      spent === 0
        ? []
        : [
            {
              userId: "u1",
              email: "ana@bolosdaana.com.br",
              open: false,
              spentUsd: 10.4,
              limitUsd: 10,
              opensAt: "2027-01-08T15:00:00Z",
            },
            {
              userId: "u2",
              email: "ze@padariadoze.com.br",
              open: true,
              spentUsd: 3.2,
              limitUsd: 20,
              opensAt: null,
            },
          ],
    fixedCosts: state.fixedCosts ?? [],
  };
}

/**
 * The domain BrotaSites registers (E51), as the route handlers answer with the simulated
 * registrar: names offered, the exact-name confirmation, and the order's step.
 */
function answerManaged(route: Route, url: URL, state: FakeState, json: Json) {
  const request = route.request();
  const action = url.pathname.split("/managed-domain")[1] ?? "";
  const managed = state.managed ?? { automated: false };
  if (request.method() === "GET") {
    return route.fulfill(
      json({
        automated: managed.automated,
        included: managed.included ?? true,
        connected: managed.connected ?? null,
        order: managed.order ?? null,
      }),
    );
  }
  const body = (request.postDataJSON() ?? {}) as Record<string, unknown>;
  if (action === "/suggestions") {
    if (managed.searchDown) {
      return route.fulfill(
        json({ error: "Não foi possível verificar o domínio agora. Tente de novo em breve." }, 503),
      );
    }
    const label = typeof body.q === "string" ? typedLabel(body.q) : null;
    const typed =
      typeof body.q === "string"
        ? {
            domain: label && `${label}.com`,
            status: !label
              ? "invalid"
              : (nameProblem(label) ?? (label.startsWith("ocupado") ? "taken" : "available")),
          }
        : null;
    const names = managed.available ?? ["padariadoze.com", "padariaze.com", "padaria-do-ze.com"];
    return route.fulfill(
      json({
        typed,
        suggestions: names.filter((name) => name !== typed?.domain).map((domain) => ({ domain })),
      }),
    );
  }
  if (action === "") {
    managed.confirmed = body;
    if (body.confirmedName !== body.domain) {
      return route.fulfill(
        json(
          { error: "O nome digitado não é igual ao domínio escolhido. Confira letra por letra." },
          400,
        ),
      );
    }
    managed.order = {
      domain: String(body.domain),
      step: "confirmed",
      slowRegistry: false,
      registersFrom: managed.registersFrom ?? null,
    };
    state.managed = managed;
    return route.fulfill(json({ order: managed.order }, 201));
  }
  return route.fulfill(json({ error: "not found" }, 404));
}

/** E51 part 4: the team's list of managed domains (one waiting for its ICANN email). */
const fakeDomainOrders: Record<string, unknown>[] = [
  {
    id: "e5100000-0000-4000-8000-000000000001",
    siteId: SITE,
    subdomain: "padaria-do-ze",
    domain: "padariadoze.com",
    registrar: "cloudflare",
    state: "active",
    verification: "pending",
    priceUsd: 10.44,
    renewalUsd: 10.44,
    expiresAt: "2027-12-01T12:00:00Z",
    attempts: 0,
    lastError: null,
    alert: "verification",
    alertedAt: "2026-12-04T12:00:00Z",
    updatedAt: "2026-12-04T12:00:00Z",
  },
  {
    id: "e5100000-0000-4000-8000-000000000002",
    siteId: null,
    subdomain: "oficina-nova",
    domain: "oficinanova.com.br",
    registrar: "opensrs",
    state: "cancelled",
    verification: "not_required",
    priceUsd: 8.06,
    renewalUsd: 8.06,
    expiresAt: null,
    attempts: 0,
    lastError: "site_deleted",
    alert: null,
    alertedAt: null,
    updatedAt: "2026-12-02T12:00:00Z",
  },
];

/** E52: the services page before any collection: every metric missing, never 0. */
export function emptyServices(): Record<string, unknown> {
  const metric = (key: string, label: string, unit: string, period: string, reason: string) => ({
    key,
    label,
    unit,
    period,
    value: null,
    asOf: null,
    stale: false,
    limit: null,
    level: "none",
    costUsd: null,
    quality: null,
    toVerify: reason === "to_verify",
    missingReason: reason,
    series: [],
  });
  return {
    collectedAt: null,
    days: 30,
    services: [
      {
        id: "ai",
        name: "IA (Claude)",
        plan: "Teto por conta, sem limite diário",
        checkedOn: "2026-12-03",
        metrics: [
          metric("spend_today", "Gasto de hoje", "usd", "day", "no_data"),
          metric("spend_month", "Gasto do mês", "usd", "month", "no_data"),
        ],
      },
      {
        id: "supabase",
        name: "Supabase",
        plan: "Free",
        checkedOn: "2026-12-03",
        metrics: [metric("db_bytes", "Banco de dados", "bytes", "now", "no_data")],
      },
      {
        id: "cloudflare",
        name: "Cloudflare (sites dos clientes)",
        plan: "Workers Free + R2",
        checkedOn: "2026-10-25",
        metrics: [
          metric(
            "workers_requests",
            "Visitas aos sites (pedidos por dia)",
            "count",
            "day",
            "not_configured",
          ),
        ],
      },
      {
        id: "vercel",
        name: "Vercel (plataforma)",
        plan: "Hobby",
        checkedOn: null,
        metrics: [
          metric(
            "function_invocations",
            "Chamadas de funções no mês",
            "count",
            "month",
            "to_verify",
          ),
        ],
      },
      {
        id: "stripe",
        name: "Pagamentos (Stripe)",
        plan: "Ainda não ligado",
        checkedOn: null,
        metrics: [
          metric(
            "payments_received",
            "Pagamentos reais aprovados no mês",
            "count",
            "month",
            "not_configured",
          ),
        ],
      },
    ],
  };
}

/**
 * E52 PR 5: trends with test payments only (revenue "Sem dados ainda", no profit), a little AI
 * cost and one published site today. Pass `revenue` to show real (Stripe live) money.
 */
export function sampleTrends(
  period: string,
  options: {
    revenue?: number[];
    costUsd?: number[];
    unreadable?: string[];
    noApprovals?: boolean;
  } = {},
): Record<string, unknown> {
  const list = buckets(parsePeriod(period), "2026-12-04");
  const n = list.length;
  const fill = (last: number, rest = 0) => list.map((_, i) => (i === n - 1 ? last : rest));
  const real = (values: Array<number | null>) => ({ values, quality: "real" });
  const costUsd = options.costUsd ?? fill(1.2, 0.4);
  const rate = 5.5;
  const revenue = options.revenue;
  const profit = revenue?.map(
    (value, i) => Math.round((value - (costUsd[i] ?? 0) * rate) * 100) / 100,
  );
  return {
    period: parsePeriod(period),
    buckets: list,
    revenue: revenue ? { gross: real(revenue), refunds: real(fill(0)), net: real(revenue) } : null,
    costUsd: real(costUsd),
    costBrl: { values: costUsd.map((value) => value * rate), quality: "estimado" },
    aiUsd: real(costUsd),
    profit: profit ? { values: profit, quality: "estimado" } : null,
    marginPerSite: profit ? { values: profit, quality: "estimado" } : null,
    created: real(fill(3, 1)),
    built: real(fill(2, 1)),
    published: real(fill(1)),
    failures: options.unreadable?.includes("falhas de geração")
      ? { values: list.map(() => null), quality: "real", unreadable: true }
      : real(fill(0)),
    approvals: real(fill(1)),
    changes: real(fill(0)),
    reviewHours: real(list.map((_, i) => (i === n - 1 && !options.noApprovals ? 4 : null))),
    rate: { brlPerUsd: rate, toVerify: true },
    unreadable: options.unreadable ?? [],
  };
}

/** E52 PR 6: what Sistema answers from the fake's state. */
export function systemFor(state: FakeState) {
  const system = state.system ?? { paused: false, reason: null };
  const unreadable = new Set(system.unreadable ?? []);
  const check = (id: string, label: string, state: string, text: string) =>
    unreadable.has(id)
      ? {
          id,
          label,
          state: "sem_leitura",
          text: "Não deu para ler agora. Tente atualizar daqui a pouco.",
        }
      : { id, label, state, text };
  return {
    checks: [
      check("database", "Banco de dados", "ok", "Respondendo."),
      check("generation", "Geração de sites", "ok", "Configurada."),
      system.paused
        ? check("pause", "Pausa da geração", "atencao", `Pausada. Motivo: ${system.reason}`)
        : check("pause", "Pausa da geração", "ok", "Funcionando normalmente."),
      check("jobs", "Fila de tarefas", "ok", "Nenhuma tarefa parada."),
      check("payments", "Pagamentos", "atencao", "Pagamentos de teste: nada é cobrado de verdade."),
    ],
    pause: {
      paused: system.paused,
      since: system.paused ? "2026-12-04T10:00:00Z" : null,
      by: system.paused ? "t1" : null,
      reason: system.reason,
      byYou: system.paused,
    },
    audit: unreadable.has("audit")
      ? null
      : (system.audit ?? [
          {
            id: 1,
            at: "2026-12-04T09:00:00Z",
            action: "site_decide",
            label: "Decisão sobre site",
            who: "Você",
            targetKind: "site",
            targetId: "s1",
            detail: { decision: "approve" },
            summary: "aprovado",
          },
        ]),
  };
}

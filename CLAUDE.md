# BrotaSites

Platform where a client answers 5 guided steps, chooses one of 3 looks and gets a site published, without ever seeing code. Each site comes from a deterministic identity engine, an AI layer that acts as art director, and an automatic reviewer: nobody approves a site by hand (E64). Sites have several pages since E56 (schema 1.3): a page only goes live with content, and with little content it is a part of the home page instead (the hybrid rule, `docs/schema-1.3.md`).

Project owner: Tiago da Silva Machado (github.com/tiagoosm). Product language (UI and generated site content): Brazilian Portuguese (pt-BR).

## Language rules

- Repository language is English: code, file and variable names, code comments, commit messages, README, everything in `docs/`, PR titles and descriptions unless the owner asks otherwise, and repo metadata.
- Product content stays in pt-BR: generated site text, form, dashboard and admin UI copy, validation messages shown to users, AI playbooks' example copy, and sample data (e.g. Padaria do Zé).
- Chat with the project owner is in Portuguese.

## How to work on this project

- Work in steps (PLAN.md). One branch per step (`step-N-name`), one pull request per step, never merged without the owner's OK. Stop at the end of each step and show a short summary.
- When a step says ASK THE OWNER, present the options with costs and limits checked in the official documentation and wait for the choice.
- Run lint, tests and build before saying a step is done.
- Before saying an interface step is done, review what changed against `docs/ux-laws.md` (its checklist) and list in the PR summary the laws touched and any conflict with a product decision.
- Do not install technologies outside the stack below without asking. Pin stable versions in `package.json`. Never use `latest`.
- Never commit secrets (API keys, tokens). Use `.env.local` (gitignored) and keep a `.env.example` up to date.
- Small commits, messages in English in the imperative mood (e.g. "Add Zod schema for the landing page").
- Ask before any irreversible or paid action. Do not create accounts, buy anything or deploy to production. Anything that depends on an owner account goes into `docs/owner-steps.md`.
- Check prices, limits and licenses in the official documentation before stating them. If that is not possible, mark them "to verify" and tell the owner.
- If something in the docs contradicts what you find in the code or in a provider's documentation, stop and tell the owner.
- Claude Code Skills may be used to build. The running product never calls the Skills API of Anthropic: it uses the playbooks and our own skills in the repository (`packages/ai/skills`), sent as text in the instructions (E64).

## Stack (decided)

- TypeScript everywhere. Monorepo with pnpm + Turborepo.
- Platform (form, client dashboard, admin, API): Next.js (App Router), Tailwind and shadcn/ui, hosted on Vercel. The Hobby plan is limited to non-commercial, personal use: move to Pro before charging clients.
- Database, auth (email and password with email confirmation; the sign-in link by email was removed on 2026-11-05) and file storage: Supabase, for platform data only. RLS on every table.
- Account emails (confirmation, password reset, email change): Supabase Auth through a custom SMTP at Resend (owner's choice of 2026-11-12, `docs/owner-steps.md`).
- Validation: Zod in `packages/schema`, the single source of truth for the form, API, AI, engine and generator. Spec: `docs/schema-1.2.md`.
- Generated sites: Astro + Tailwind, static HTML, no database, no external requests.
- Site hosting: one Cloudflare Worker + R2 + KV, on a base domain separate from the platform's (`BASE_DOMAIN`). Client custom domains through Cloudflare for SaaS. See "Site hosting: options and limits" and `docs/hosting.md`.
- AI: Claude through the Anthropic SDK, behind an `AiProvider` interface. The model comes from an environment variable.
- Job queue: Trigger.dev (owner's choice in step E10).
- Tests: Vitest, Playwright, axe, Lighthouse. CI on GitHub Actions.
- Payments: Stripe (hosted Checkout, Pix and card; decision of 2026-12-04, replaces Asaas), confirmed only by its signed webhook. Test keys until the owner turns live mode on (`docs/owner-steps.md`). Confirm Stripe fees in the account before fixing final prices.

## Commercial model (decision of 2026-10-25)

- Creating, editing and seeing the directions and the finished site is free. Publishing is a one-time payment per site in one of three plans (E50): Essencial R$ 197, Completo R$ 297, Premium R$ 497. No monthly plan. No watermark on client sites.
- Exception (E67, owner's decision of 2026-12-30): the accounts in `public.admins` have no generation limits on their own sites and publish by courtesy, with no plan and no payment (`site_courtesies`, never `payments`). The one rule is `private.is_team_account`, asked with the site's owner (`docs/product.md`, "Team accounts").
- Included in every plan: 12 months of hosting. Changes through the dashboard: 7 days (Essencial), 30 days (Completo), 12 months (Premium); after that, changes are paid separately, with the price stated up front. The static export of the site (Completo and Premium) opens after the 7 guarantee days, when the site becomes the client's.
- After 12 months: optional yearly renewal at the plan's price (`renewalPerYear`: Essencial R$ 79, Completo R$ 149, Premium R$ 249; E54). It is a one-time payment from the site's page (Stripe, card or Pix), never a subscription; it opens 60 days before the end, each one adds 12 months from the current end, and only one ahead at a time. Without renewal the site goes into a 30-day grace period (still online, notices on the dashboard, the copy to download in the plans with one) and then offline, taken by the system; nothing is deleted, but the renewal closes when the grace ends. Values in `config/limits.ts` (`renewal`).
- Domain (Completo and Premium): a managed `.com` domain registered by BrotaSites at the Cloudflare Registrar (E51, E54), with no price of its own, registered only after the 7 guarantee days (`registerWhen: "afterGuarantee"`) and renewed with the hosting. Automatic registration is on in production since 2026-12-22, with the owner's OK (`DOMAINS_REGISTRAR_MODE=live`; how to stop it: `docs/owner-steps.md`, step 10). It is the only way to have a domain since E59: connecting one the client already has (E25) was removed; one connected before keeps working. While registration is off, no plan, page or term promises a domain. Essencial uses `seunegocio.<BASE_DOMAIN>`.
- 7-day withdrawal (direito de arrependimento, decision of 2026-11-14): full refund within 7 days of the payment, done from the site's page; after that, no refund. It also applies to a renewal (E54), asked for from the site's page ("Desistir da renovação", E55) or by email, and refunded by the team in Stripe; a domain already renewed at the registrar is not undone. The text still waits for a lawyer (`legalReviewed: false`); no page says so since E59, the pending review is tracked in `docs/legal-compliance.md` and `docs/owner-steps.md`. Rules, sources and gaps: `docs/legal-compliance.md`.
- Every value lives in `apps/platform/src/config/pricing.ts` (including each plan's optional `launchPrice`, `null` today, and `testPrice`, `null` since 2026-12-21 after the owner's real-payment test of E58, `docs/owner-steps.md`). Never hard-code a price elsewhere.
- Never compare prices with freelancers or competitors in product copy.

## Product rules

- No loading screen: generation is asynchronous. The client sends the form and can close the page; status shows on the account page "Meus sites" (`/meus-sites`), with in-site notices. No notification emails in this round; the only emails sent are the account's own (email confirmation, password reset, email change). Any future email to a client only when the client must act (owner's decision of 2026-12-01); status stays on the page.
- There is no live preview while answering the form (decision of 2026-10-27). The client sees only the 3 art directions and the finished site (private address, not indexed, with a token).
- Directions: ids `fiel-a-marca`, `evolucao`, `contraste` (never change), shown as "Do seu jeito", "Um passo além", "Outro caminho" (E57). Colors the client chose (E59): exact in "Do seu jeito"; the same hue (at most 15° away) in other tones in "Um passo além"; in "Outro caminho", at least one of them exact and visible on an inverted page. The logo is never recolored in any of them. 3 free rounds of directions per site (the first and 2 redos), then 1 round per hour; the count never resets and choosing is never blocked. One unpaid site in progress per account. Unpaid sites idle for 30 days are deleted, with dashboard warnings 7 days and 1 day before. Every value lives in `apps/platform/src/config/limits.ts`. After approval the identity is locked; only content, images, contact details, pages (and the home page's parts) and colors (with AA contrast) can change.
- Every site goes through the automatic reviewer and its mandatory gates (blocked topics, measured checks, forbidden promises by family, registration, minors, compliance; no variable turns them off). No site waits for a person (E64). A failing gate goes through the cascade (repair, another composition, the safety composition); what is left goes to the client when it comes from their own answers ("Falta um ajuste seu"), and only the rest becomes an incident for the team. A failed job runs again up to 4 times, with growing waits. See `docs/ai-and-reviewer.md`, "Review policy".
- No contact form, no cookies and no analytics script on client sites. Their visits are counted only on the server, by the Worker (owner's request of 2026-12-28): totals per site and day, no IP address stored, nothing in the page. The platform counts its own pages the same way, without cookies (`docs/hosting.md`, "Visits"). Contact through WhatsApp (wa.me), phone and email. Maps only as a "Como chegar" link button.

## Site hosting: options and limits

Checked in the official docs on 2026-10-25 (USD, before taxes):

| Option | Limits that matter | Cost |
|---|---|---|
| Cloudflare Pages, one project per client (rejected) | 100 projects per account; 100 custom domains per project on Free | Free |
| **R2 + one Worker (chosen, in code)** | Workers Free: 100,000 requests/day, 10 ms CPU per request, 100 Workers per account; 1,000 routes and 100 custom domains per zone | Free tier, or Workers Paid at $5/month (10M requests and 30M CPU ms included, then $0.30 per million requests and $0.02 per million CPU ms) |
| R2 storage for that Worker | Free tier per month: 10 GB-month, 1M Class A and 10M Class B operations | Then $0.015/GB-month, $4.50 per million Class A, $0.36 per million Class B; egress free |
| Worker with static assets (one Worker, sites bundled in) | 20,000 files per version on Free, 100,000 on Paid; 25 MiB per file; every publish redeploys all sites | Asset requests free |
| Client custom domains (Cloudflare for SaaS, on the `BASE_DOMAIN` zone) | 100 custom hostnames included, up to 50,000 | $0.10 per extra hostname/month |
| Workers KV (site pointers and status) | to verify when implementing (E12) | to verify |

- Client sites live on `BASE_DOMAIN` (decision of 2026-10-27), not on the platform's domain, so an abusive site cannot hurt the platform's reputation and platform cookies never reach client sites. The rule: the platform and the sites always on different registrable domains. Domains (E28): the platform on `brotasites.com.br` (team's area on `admin.brotasites.com.br`), the client sites on `brotasites.com`. Every address is read from the environment in `apps/platform/src/lib/domains/hosts.ts`; never write a domain by hand. Use `localhost` and `sites.localhost` in development.
- One `*.BASE_DOMAIN/*` route covers every subdomain, so the per-zone limits on routes and custom domains do not grow with clients.
- Move to Workers Paid before the sites near 100,000 requests per day: on Free, requests past the limit fail.

Sources: developers.cloudflare.com (`/pages/platform/limits/`, `/workers/platform/pricing/`, `/workers/platform/limits/`, `/r2/pricing/`, `/cloudflare-for-platforms/cloudflare-for-saas/plans/`) and vercel.com/docs/plans/hobby.

## AI rules (non-negotiable)

- Never invent testimonials, reviews, numbers, statistics, awards, badges, certifications or contact details.
- The testimonials section can only be enabled with at least one real, authorized testimonial.
- Factual content (prices, opening hours, address, years in business, professional registration) comes only from the form. The AI only rewrites and organizes it.
- Fields edited by hand by the client are listed in `ai.userEditedFields` and are never overwritten.
- Never generate photos of the business and never redraw the logo. Without a logo, generate a monogram.
- New sites are drawn by the AI (E64, `docs/freeform.md`): it writes the HTML and CSS of the page, and every answer goes through an allowlist filter with real parsers, slots for the client's data and measured checks. It never produces URLs and never produces JavaScript. The catalog's engine (JSON validated against a closed catalog) is the reserve, serves the sites made with it, and comes back for new ones with `SITE_ENGINE=catalog`.
- Before the payment the client sees the three samples and the whole home page; the other pages are drawn after the payment is confirmed. A site already approved is never drawn again.
- Inside the catalog, and inside the filter, the art director is free (owner's rule, 2026-12-24): what we suggest (starting points, recommended compositions) is never an order, and no change may narrow its choices without the owner's OK.
- New directions draw no loose geometric shapes (owner's rule, E62).
- New directions have no square button (owner's rule, E63): at least 12 px of corner, whatever the shape; cards and photos keep the shape the AI chose.
- New sites move (owner's rule, E66): scroll, hover and text movements, varied from site to site, in CSS only, chosen or written by the AI when it draws the page (`docs/freeform.md`, "Motion"). Nothing stays hidden without them, and they stop for who asks for less motion.
- The AI never receives secrets or tools. Client text always goes in as delimited data.
- AI cost per site: target US$ 0.70 to 0.90, alert at a monthly average of US$ 1.20 (`config/limits.ts`, `docs/ai-evals/`). No ceiling per site (E64): the limit is per account, US$ 10 every 30 days (`AI_MAX_COST_PER_ACCOUNT_USD`, owner's choice of 2026-12-28); each paid site adds the same again and is never held. No global daily limit: an abnormal day only alerts the team.
- If the output fails validation: retry once; then use the engine alone; if that also fails, set the site to "needs attention" and alert the admin.

## Structure

```
brotasites/
├── apps/
│   ├── platform/          # Next.js: form, client dashboard, admin, API
│   ├── preview/           # live preview server: removed in E10 (no live preview)
│   └── sites-worker/      # Cloudflare Worker serving client sites from R2 + KV
├── packages/
│   ├── schema/            # Zod + types (the heart of the project)
│   ├── catalog/           # tokens, families, personalities, ornaments, variants
│   ├── engine/            # deterministic identity engine
│   ├── templates/         # Astro: sections and variants
│   ├── generator/         # JSON + identity -> static site
│   ├── freeform/          # E64: filter and slots for pages the AI writes (prototype only)
│   ├── ai/                # providers, playbooks, evaluations
│   └── reviewer/          # deterministic checks + reviewer agent
├── supabase/              # migrations and RLS tests
├── docs/
├── CLAUDE.md
├── PLAN.md
├── THIRD_PARTY_LICENSES.md
└── README.md
```

## Reference documents (`docs/` folder)

- `product.md`: pricing, what is included, site statuses, payments.
- `form-flow.md`: the 5 form steps (then choosing the look and publishing), minimum to generate, missing data.
- `schema-1.2.md`: the configuration JSON (replaces v1.1, kept in `docs/legacy/`). `schema-1.3.md`: 1.2 plus pages for multipage sites (E56), with `site-config.example.v13.json` and `site-config.schema.v13.json`; 1.2 sites keep working.
- `site-config.example.json`: filled-in example (Padaria do Zé), v1.2. `site-config.schema.json`: JSON Schema generated from Zod (`pnpm --filter @brotasites/schema json-schema`).
- `categories.md`: families, categories, blocked categories and per-topic rules.
- `art-direction.md`: personalities, design tokens, typography, heroes, variant tests.
- `default-motion.md`: the single motion choreography of generated sites.
- `blocks.md`: the block primitives, their limits, the renderer and the recipes (E56).
- `ai-and-reviewer.md`: AI providers, art director, copy, evaluations, reviewer, visual critic, and the team panel on AI quality and cost (E56).
- `ai-evals/`: the evaluator's reports, the visual baselines (contact sheets, with a logo sheet since E57), the taste regression's baseline, variety reports, the cost per site (E56) and the before and after of E57 (`e57-comparison-2026-12-13.md`), of E58 (`e58-comparison-2026-12-17.md`), of E62 (`e62-comparison-2026-12-24.md`) and of E63 (`e63-comparison-2026-12-24.md`).
- `security.md`, `abuse-and-content.md`: security requirements and abuse policy.
- `freeform.md`: the engine where the AI writes the page (E64): filter, slots, checks, prototype. Not in the product yet.
- `hosting.md`: Worker, R2, KV, publishing, custom domains.
- `catalog-promotion.md`: how the catalog grows; restricted code layer (off).
- `blind-test.md`: the "does not look like AI" criterion.
- `owner-steps.md`: accounts and decisions that depend on the owner.
- `platform-design.md`, `platform-copy.md`: the platform's own look and copy (not client sites).
- `legal-compliance.md`: consumer, internet and data law applied (withdrawal, record keeping), sources and gaps.
- `ux-laws.md`: the 20 UX laws, the rule each sets here, how it is checked, and the review checklist. `ux-audit.md`: the first audit against them (E22).
- `design-references.md`: references reviewed (principles only), the catalog candidates of E61 and the owner's choice; one file per family in `design-references/`.

## Open questions (owner's decision)

- AI model (step E8, with checked options). The job queue is decided: Trigger.dev (E10).
- Legal texts (Terms, Privacy, guarantee and refund) and invoicing: with a lawyer and an accountant.
- Launch prices, if any (`launchPrice` per plan in `pricing.ts`, `null` today).
- Stripe fees for Pix and card (confirm in the account).
- Repository visibility: the master plan assumes a private repository; it is currently public.
- The INPI check of the name (`brotasites.com.br` is registered at Registro.br and `brotasites.com`, the sites' domain, at Cloudflare).

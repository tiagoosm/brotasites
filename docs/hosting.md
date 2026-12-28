# Client site hosting

A single Cloudflare Worker serves every site (`apps/sites-worker`). Do not use "one project per client": Cloudflare Pages allows 100 projects per account. Verified limits and prices are in the "Site hosting" table of `CLAUDE.md`.

## Design (built in E12)

- **R2:** the files of each deploy under `sites/{subdomain}/{version}/...`, its .zip under `exports/{subdomain}/{version}.zip`, and private previews under `previews/{siteId}/{token}/...`.
- **KV** (`packages/generator/src/kv.ts`, binding `HOSTING`):
  - `site:{subdomain}` → `{"version", "previous", "state", "updatedAt"}`. States: `active`, `grace` (still online), `suspended` (a neutral "Site indisponível" page, 503) and `offline` ("Site fora do ar", 410). Since E54 the daily renewal routine sets `grace` when the paid hosting ends and `offline` (by the system) after the grace days, and back to `active` when a renewal is paid (`lib/server/renewal-routine.ts`).
  - `domain:{host}` → the subdomain a client's own domain serves.
  - `preview:{siteId}` → `{"token", "expiresAt"}`: only that token opens the preview, for 30 days after each build (KV also deletes the key then).
  - Sites published before KV keep working from R2's `sites/{subdomain}/current`.
- **Worker** (`apps/sites-worker`): resolves the host (a subdomain of `BASE_DOMAIN`, `previa.{BASE_DOMAIN}`, a client's domain from KV, or, in tests and local `wrangler dev` only, a workers.dev host by path; production has workers.dev off and answers only on its routes), reads KV, serves the file from R2 with the security headers, and answers the 404, suspended and offline pages. Previews: `previa.{BASE_DOMAIN}/{siteId}/{token}/` (192-bit token), `noindex`, `no-store`, no referrer. Earlier drafts of this document called the preview host `ver.`; it is `previa.` in the code and in the platform.
- **Multipage sites (schema 1.3, E56 PR 5a):** a page is a folder (`sobre/index.html`); the Worker already finds `/sobre` and `/sobre/` (`candidateKeys`), on the published host, the preview, a client's domain and the export alike. `sitemap.xml` is served only on the published site: the preview and the testing address answer 404 for it (they are `noindex`). The .zip export holds every page and the sitemap, whose addresses are the site's canonical ones. Weight and build time grow with the pages: every page stays within the reviewer's budget (`WEIGHT_BUDGET`), and the shared CSS, fonts and script are cached once.
- **Publish** (`deployToR2`): upload the version and its .zip to R2, then switch `site:{subdomain}` in KV, keeping the previous version. Rolling back is `rollbackSite`, one KV write. Publishing never lifts a suspension.
- **Export:** the platform gives the paying owner of a live site a link valid for 10 minutes, `previa.{BASE_DOMAIN}/_export/{subdomain}?exp=...&sig=...` (HMAC-SHA256 with `EXPORT_SECRET`, shared by the platform and the Worker); the Worker streams that version's .zip. E50: the platform only gives the link once the site is the client's, `guaranteeDays` after the payment, in a plan with a copy (Completo, Premium), and never after a withdrawal (`apps/platform/src/lib/ownership.ts`, `api/sites/[id]/export`).
- **Suspension:** an admin's suspension (E11) sets the state in KV through the Cloudflare API; it can take up to 60 s to reach every location.
- **Domain:** in the Completo and Premium plans, registered by BrotaSites ("Managed domains" below). Domains connected by clients before E59 keep working ("Domains connected before E59").
- **Batch rebuild:** when the template is fixed, regenerate every site from its JSON and locked identity, with a visual comparison, a gradual rollout and a quick rollback (not built yet).
- **Locally:** `pnpm --filter @brotasites/sites-worker dev` runs the Worker in Miniflare with local R2 and KV; `test/local/miniflare.test.ts` does the same in CI. Both use a copy of `wrangler.jsonc` without the production routes (`dev/local-config.ts`), because `wrangler dev` rewrites every request to the first route's host.
- **Publishing (E35):** only from GitHub, by hand: Actions > "Deploy Worker" runs `wrangler deploy` on `main`, which uploads the Worker and sets the routes `*.brotasites.com/*` and `brotasites.com/*`. `workers_dev` and `preview_urls` are `false` (E35c): the Worker has no workers.dev address in production, and the account's workers.dev subdomain, shared with other Workers, is never touched. The routes need proxied DNS records (`*` and the root, to a reserved address) to receive requests. Steps and how to revert: `docs/owner-steps.md`.

## Domains (E28)

- **The rule:** the platform (`brotasites.com.br`, Vercel) and the client sites (`brotasites.com`, `BASE_DOMAIN`, this Worker) always on different registrable domains (`docs/security.md`, section 1). The team's area is `admin.brotasites.com.br` (`NEXT_PUBLIC_ADMIN_HOST`), on the platform's side.
- **Hosts of the sites domain:** `<subdomain>.brotasites.com` (a client's site), `previa.brotasites.com` (previews and the .zip export), `clientes.brotasites.com` (the CNAME target of client domains). `www`, `admin`, `previa`, `clientes` and the other reserved names can never be a client's subdomain (`packages/schema/src/v1.2/reserved.ts`).
- **The bare domain:** `brotasites.com` and `www.brotasites.com` redirect (301, path and query kept) to the platform's address, from the Worker's `PLATFORM_URL` variable. They need their own route besides `*.brotasites.com/*`: `brotasites.com/*` (and a proxied DNS record for the root).
- **HSTS:** per address, set by the Worker (`withHsts` in `apps/sites-worker/src/index.ts`): with `includeSubDomains` on the sites domain, without it on a client's domain, never over HTTP or on workers.dev.

## Generation jobs and previews (built in E10)

- **Queue:** Trigger.dev (decision in `docs/owner-steps.md`). The database is the source of truth: the platform's database functions (`request_directions`, `choose_direction`, `request_rebuild`, `server_approve`, `server_confirm_payment`) write a `jobs` row, then the platform triggers the `site-job` task of `apps/jobs` with the job id (`/api/jobs/start`, with `TRIGGER_SECRET_KEY`). The task claims the row (`claim_job`), so a job that is never triggered stays queued for the local runner (`pnpm --filter @brotasites/jobs dev:local`) or a later trigger. Each job is retried once, then the site goes to "needs attention".
- **Machine (E37):** `site-job` runs on `medium-2x` (2 vCPU, 4 GB). The default `small-1x` (0.5 vCPU, 0.5 GB) was killed for memory (`TASK_PROCESS_OOM_KILLED`) on the first real run, because a job runs `astro build` (Vite, Tailwind, sharp) and Chromium.
  - **Out of memory:** a run killed for memory gets one more attempt on `large-1x` (4 vCPU, 8 GB), the only retry Trigger.dev makes (`catchError` skips the others; the pipeline keeps its own). That attempt puts its job back in the queue first, because the killed process left it `running`.
  - **Chromium:** one browser per run, one context per screenshot taken one after the other, launched with `--disable-dev-shm-usage` (the sandbox stays on).
  - **`site-purge`:** stays on the default machine (it only deletes files and keys).
- **A job left `running` (E37):** if its process died, the platform takes it as stuck after 45 minutes (`STUCK_RUNNING_MINUTES`, above the task's 30-minute `maxDuration`). The client sees "Tentar de novo", which puts it back in the queue (only if it is still `running` and that old), and the team's overview counts it.
- **Jobs:** `directions` (engine and art director, 3 directions, screenshots at 390 and 1280 px into the private `site-renders` bucket), `build` (approved identity, AI copy, reviewer with up to 2 fix rounds, private preview), `publish` (only with a paid publish payment).
- **Private preview of the finished site:** R2 key `previews/{siteId}/{token}/...`, served by `apps/sites-worker` at `previa.{BASE_DOMAIN}/{siteId}/{token}/` with `noindex`, `no-store` and the strict CSP. The token has 192 random bits (24 bytes, base64url). The platform links to it with `NEXT_PUBLIC_PREVIEW_ORIGIN`. In development the local runner serves the same paths at `http://127.0.0.1:4500`.
- **Photos:** clients upload into the private `site-uploads` bucket; the job re-encodes each photo (no metadata) before any site uses it, so only clean copies reach R2.

## Keeping Supabase awake (2026-11-02)

Supabase pauses Free plan projects with too little database activity over 7 days; its docs say "a few user requests to the database each day" are typically enough (supabase.com/docs/guides/platform/free-project-pausing). The project was paused once for inactivity before launch. Two daily layers now keep it active:

1. **Vercel Cron** (`apps/platform/vercel.json`): every day at 11:17 UTC (08:17 in Brasília) Vercel calls `GET /api/cron/keep-alive` on the production deployment. The route checks the `CRON_SECRET` bearer token (set in Vercel, production only; never in the repository), then runs three read-only count queries (sites, profiles, notifications) with the server key. Anyone else gets 401. Vercel's Hobby limits on cron jobs (how many, how often, timing precision) are to verify in vercel.com/docs/cron-jobs/usage-and-pricing; one job a day is the least any plan allows.
2. **Claude scheduled task** "Supabase keep-alive diário" (19:43 in Brasília): it checks the project's status, restores it if it was paused, and runs five read-only queries through the Supabase connector. It runs in the Claude Code session that created it, so it lasts while that session exists.

If the project is paused anyway: Supabase Dashboard > the project > Resume project (possible for 90 days). Moving to Supabase Pro removes pausing altogether.

## Cleaning up idle sites (E24)

The same daily Vercel Cron that keeps Supabase awake (`/api/cron/keep-alive`) also runs the cleanup (`apps/platform/src/lib/server/cleanup.ts`): first the dashboard warnings (7 days and 1 day before), then the sites past their deadline, at most 25 per run, each removed in the database and then its files (uploads, images, renders, the preview pointer in KV, and the purge job for anything published). One schedule instead of two keeps within the Hobby plan's cron limits (to verify in the Vercel docs before adding more). The team panel's `/admin/limites` shows a dry run of what the next 7 days would delete.

## Taking offline and deleting a site (E42)

- **Order:** the database decides and records (`server_take_offline`, `server_restore_online`, `server_request_deletion`, `server_cancel_deletion`, `server_delete_site_now`); then the platform sets `site:<subdomain>` to `offline` (or back to `active`/`grace`) in KV (`lib/server/takedown.ts`). On a deletion, KV goes `offline` first, then the files in Storage, the preview pointer and the R2 purge (`site_purges`); the client's domain is queued in `domain_purges` by the database and removed by the daily routine. A cleanup never throws: if it fails, the site is already offline and the queues retry.
- **The client's own domain** maps to the same `site:` record, so an offline site answers 410 there too.
- **Scheduled deletions:** the same daily cron runs the due ones (`runScheduledDeletions`, at most 25 per run, before the domain routine); a failure is recorded on the site (`deletion_attempts`, `deletion_error`, up to 10 tries) for the team to see.

## Managed domains (E51)

The Completo and Premium plans include a domain that BrotaSites registers (as the holder) and runs: one Cloudflare zone per domain in the BrotaSites account, the registry's nameservers pointed at it, the sites Worker attached to the bare domain and the www as Workers Custom Domains, then KV `domain:<host>`. The bare domain is the main address by default (`config/domains.ts`, `primary`), the www redirects to it, and the BrotaSites address redirects to it too. Code: `apps/platform/src/lib/domains/zone-hosting.ts` (simulated and Cloudflare), `apps/platform/src/lib/server/managed-domain.ts` (one step per call: create_zone, set_nameservers, await_zone, attach, await_certificate, serve, active). A failure anywhere leaves `<subdomain>.<BASE_DOMAIN>` as it was. When a domain starts or stops being the main address, the live site is built again for it (`lib/server/republish.ts`, a `publish` job with `republish: true`; `apps/jobs` reads the active main domain from `site_domains`), so the canonical, Open Graph and structured data name it.

**Facts checked on 2026-12-01** (Cloudflare's docs repository, `cloudflare/cloudflare-docs`, read through raw.githubusercontent.com because developers.cloudflare.com did not resolve from the build machine; and the official API schema, `cloudflare/api-schemas` `openapi.json`):

| Fact | Source | Status |
| --- | --- | --- |
| Registrar API is beta; "Only a subset of supported Cloudflare Registrar extensions are available through the API beta"; `.com` appears in examples; `.com.br`/`.br` not mentioned | `registrar/registrar-api.mdx` | confirmed |
| "Renewals are not yet available through the API." "Transfers are not yet available through the API." `auto_renew` defaults to `false`; `privacy_mode` defaults to `redaction` when supported; the account's default payment method is charged; a default registrant contact is required | `registrar/registrar-api.mdx` | confirmed |
| "At most 100 domains per account" (Registrar API) | — | **not found** in the docs read; the API schema says instead "A single account may own up to 500 domains in total across registrations created through either the dashboard or this API" (`POST .../registrations`, read 2026-12-01) |
| Zone creation: `POST /zones {name, account: {id}, type: "full"}`; result `status` in `initializing, pending, active, moved`, `name_servers` | `api-schemas` openapi.json | confirmed |
| A zone created by API starts **Pending**; on the Free plan it is deleted if not active within 28 days | `dns/zone-setups/reference/domain-status.mdx` | confirmed |
| Zone creation rate limit (25 per 10 minutes) and the **limit of zones per account** | — | **not found**: to verify on the account; `config/domains.ts` caps new domains at `maxZones` (100) meanwhile |
| Workers Custom Domains: "Cloudflare will create DNS records and issue necessary certificates on your behalf"; exact hostname match only (the apex and the www are attached separately); cannot be created on a hostname with a CNAME record; 100 custom domains per zone | `workers/configuration/routing/custom-domains.mdx`, `workers/platform/limits.mdx` | confirmed |
| `PUT /accounts/{account_id}/workers/domains {hostname, service, zone_id}` | `api-schemas` openapi.json | confirmed |
| Universal SSL is issued after the zone is active and covers the apex and first-level subdomains; `GET /zones/{zone_id}/ssl/verification` gives `certificate_status` | `ssl/edge-certificates/universal-ssl`, openapi.json | confirmed |
| "If you change your routes in the dashboard, Wrangler will override them in the next deploy with the routes you have set in your Wrangler configuration file" | `workers/wrangler/configuration.mdx` | confirmed; **whether `wrangler deploy` also removes Custom Domains created by API is not stated: to verify on the first real deploy** (E51 part 2 re-attaches them in the daily routine, an idempotent PUT) |
| Token permissions: Zone Edit, DNS Write, Workers Scripts Edit (Workers Routes Edit for routes); the Registrar permission was not found | `fundamentals/api/reference/permissions.mdx` | partly confirmed |

### Registering (E51 part 2)

BrotaSites registers the domain as the holder, with the registrar the domain's ending picks (`config/domains.ts`, `registrarByTld`). **Offered today: `.com` only, at the Cloudflare Registrar** (owner's decision of 2026-12-02). `.com.br` would go through OpenSRS, whose code stays in place; its API only answers IP addresses whitelisted in its panel ("make sure IP is whitelisted in RWI", the official toolkit's `opensrs/Base.php`), and the platform's functions on Vercel have no fixed IP unless Vercel's Static IPs are bought (price and plans not found in the docs read on 2026-12-02: to verify). A `.com.br` is not offered. Code: `apps/platform/src/lib/domains/registrar.ts` (the `DomainRegistrar` interface; `SimulatedRegistrar`, `CloudflareRegistrar`, `OpenSrsRegistrar`), `lib/domains/xcp.ts` (OpenSRS messages), `lib/domains/registrant.ts` (the holder, from `DOMAIN_REGISTRANT_*`), `lib/server/domain-orders.ts` (the order, its locks and the routine) and the migration `20261202000000_domain_orders.sql` (**not applied**).

- **The order:** `requested` (the client typed the exact name again and confirmed) → `registering` → `registry_pending` (`.com.br`, the registry answers later) → `registered` → `dns_pending` → `activating` → `active`; or `failed` / `cancelled`; `expiring` / `expired` are for the renewal (E51 part 4). The zone is created before the registration, so its nameservers go with it (OpenSRS `nameserver_list`); then `managed-domain.ts` takes it to the air.
- **Money locks, all before any billable call:** `DOMAINS_REGISTRAR_MODE=live` exactly (`off`, or anything else in production, registers nothing and waiting orders wait; in development, the simulated registrar, which never calls anyone; live without the registrar's or the zones' credentials waits and alerts, never falls back); only a paid site on a plan with a domain, one order per site and per domain, never alongside a connected domain (database); the exact name confirmed (database); a fresh availability and price check at the order and again before registering, refused above `DOMAINS_MAX_PRICE_USD` (default 20), premium names never; at most `DOMAINS_MAX_PER_DAY` (default 2) orders and registrations in 24 hours; the holder's data valid.
- **Sandbox mode (test, added 2026-12-02):** `DOMAINS_REGISTRAR_MODE=sandbox` calls the Cloudflare Registrar's test mirror, `/accounts/{id}/registrar-sandbox/...` (same calls as `/registrar/`: domain-check, registrations, registration-status; checked in Cloudflare's official API schema on 2026-12-02). Its descriptions do not say "billable" like the real ones, but no page says it is free: confirm on the account's billing after the first call. Test orders are stored as `cloudflare_sandbox`, are never sent to the real registrar (an order always keeps the registrar it was made with), use the simulated hosting, stop once registered (no zone, address, DNS or HTTPS: sandbox domains do not exist on the internet), stay out of the team's costs and can be cancelled by the team at any state. Steps: `docs/owner-steps.md`, step 9b.
- **Never twice:** `register_called_at` is saved before the billable call. A lost answer (timeout, network, 5xx, a broken answer) leaves the order in `registering`; the next attempt reads the registration back first (`status`: Cloudflare `GET .../registrations/{domain}`, then its workflow; OpenSRS `GET_ORDER_INFO`, or `GET_ORDERS_BY_DOMAIN` without an order id) and registers again only when the registrar has nothing after 15 minutes. Neither registrar offers an idempotency key: Cloudflare allows one registration per domain; OpenSRS gets the same storefront profile for the same order.
- **Audit:** every real call (check, create_zone, register, status, verification, reattach) and every state change is a row in `domain_order_events` (codes and references only, never the holder's data).
- **The routine:** `/api/cron/domain-orders` (CRON_SECRET) and the daily keep-alive run it: at most `routineBatch` (20) orders a run, up to 4 steps each, backoff 5 min doubling up to 12 h on errors, one alert per reason (`stuck`, `registry_slow` after 3 days, `verification` after 3 days, `failed`, `price_limit`, `daily_limit`, `registrar_missing`, `registrant_invalid`, `zone_limit`). It also re-attaches the Worker to active domains (an idempotent PUT), in case a deploy removed them. Trigger.dev calls the route every 15 minutes (E54 PR 3: task `domain-orders` in `apps/jobs`, `PLATFORM_CRON_URL` and `CRON_SECRET` in its Production environment). One run at a time: `routine_runs` holds a lock for at most `routineLockMinutes` (10), shared with the daily keep-alive; a call while it is held moves nothing (`skipped: "locked"`). When no good run happened for `routineStaleMinutes` (60) while orders wait, "Hoje" shows "Rotina de domínios parada" (migration `20261215000000_routine_runs.sql`).
- **`.com` (ICANN):** the holder confirms an email after registering; the order goes on the air meanwhile and the team is told if it is not confirmed in 3 days. The Cloudflare API has no read of that verification: the team checks the holder's inbox.
- **`.com.br`:** the four contacts (owner, admin, billing, tech) are the holder's; the CNPJ goes as `tld_data.br_register_number` (the toolkit's `specialrequirements/BR.php`); the registration is asynchronous.

**Facts checked on 2026-12-01:**

| Fact | Source | Status |
| --- | --- | --- |
| `POST /accounts/{id}/registrar/domain-check {domains}`: at most 20 domains; `registrable`, `tier`, `reason` (`extension_not_supported_via_api`, `extension_not_supported`, `extension_disallows_registration`, `domain_premium`, `domain_unavailable`), `pricing` only when registrable | `api-schemas` openapi.json | confirmed |
| `POST .../registrations`: billable, non-refundable; `years` 1 to 10; `auto_renew` default false (true authorizes a card charge up to 30 days before expiry); `privacy_mode` default `redaction`; premium not supported; `Prefer: respond-async` answers 202 with a workflow (`pending`, `in_progress`, `action_required`, `blocked`, `succeeded`, `failed`); contacts `{registrant, administrator, technical, billing}` with `email`, `phone` (`+CC.NUMBER`), `postal_info {name, organization, address {street, city, state, postal_code, country_code}}` | openapi.json | confirmed |
| Up to 500 domains per account | openapi.json | confirmed (replaces the "100" above) |
| `.com` at the Cloudflare Registrar: USD 11.17 (first year), "at cost" ("only charge you what is paid to the registry … No markup", `registrar/index.mdx`) | the owner's account, 2026-12-02; docs read the same day | confirmed (renewal follows the registry's list price; not seen separately) |
| Extensions not available by API: `giving, mom, inc, lol, sh, link, cc, new`; `.com.br` support by the Cloudflare Registrar | openapi.json | first part confirmed; **`.com.br` not stated** (OpenSRS handles it) |
| Renewal by API | openapi.json | only `PATCH .../registrations/{domain} {auto_renew}`; no renew call (E51 part 4) |
| **Transfers:** the docs page (`registrar-api.mdx`) says "Transfers are not yet available through the API"; the schema has `POST .../registrations/{domain}/transfer-in` | docs vs openapi.json | **do not match**; not used by this code (transfer out is "on request", E51 part 4) |
| Registrant (ICANN) verification read | openapi.json | **not found** |
| Token permission for the Registrar | — | **not found** |
| OpenSRS transport: `POST /` on port 55443, `X-Username`, `X-Signature = md5(md5(xml + key) + key)`, the `OPS_envelope` with `dt_assoc`, `dt_array`, `item` | toolkit `opensrs/Base.php`, `opensrs/Ops.php` | confirmed |
| `SW_REGISTER` required: `domain, custom_nameservers, custom_tech_contact, period, reg_username, reg_password, reg_type`; `contact_set {owner, admin, billing, tech}`; `nameserver_list [{name, sortorder}]`; `.br`: `tld_data.br_register_number`; `forced_pending` = short balance | toolkit `SWRegister.php`, `dataconversion/.../SWRegister.php`, `specialrequirements/BR.php` | confirmed |
| `LOOKUP` answers `status: available` | toolkit demo | confirmed |
| `GET_PRICE` answer field `price` and its currency; `GET_ORDER_INFO` `field_hash.status` values (`completed`, `declined`, `cancelled`); `GET_ORDERS_BY_DOMAIN` `orders[].id`; `GET_REGISTRANT_VERIFICATION_STATUS` `registrant_verification_status`; phone format `+55.<number>` | toolkit (names of the calls only) | **to verify** in the OpenSRS test environment before live |
| Whether `.com.br` at OpenSRS needs more than the CNPJ (Registro.br's contact IDs) | — | **to verify** with OpenSRS |
| OpenSRS documentation site | — | did not answer from the build machine (DNS) |

### What the client sees (E51 part 3)

- **On or off at runtime:** `lib/domains/automated.ts` says whether BrotaSites registers domains now (live registrars, real hosting and a valid holder; or the simulated registrar, never on the production deployment). Off, no plan card, FAQ or term promises a domain (E59), new names cannot be chosen, and orders already made keep showing their progress. On, the cards, the checkout (`/api/domains/offer`) and the help say "Domínio próprio incluído (.com)"; the home and help pages read it when built, so a redeploy follows a change.
- **"Seu domínio"** on the page of a published site on Completo or Premium (`components/domains/managed-domain.tsx`, E59): the client types the name they want and sees whether it is free (`lib/domains/suggestions.ts`: "Padaria do Zé", `www.padariadoze.com.br` and `padariadoze.com` are all `padariadoze.com`), with 3 to 6 other free names from the business name and its city; a premium, taken or too expensive name is never offered. A name with "brotasites", or that imitates a bank, a government body or a brand (split by hyphens or joined), is refused in the search, in the order and again before registering. If no registrar answers, the page says so (503), never "no names". The chosen name is typed again to confirm (it cannot change later). The order (`/api/sites/[id]/managed-domain`) shows four steps: Pedido confirmado (with the day the registration starts, that the name is not held until then, and that the site is already live at its BrotaSites address), Registro do domínio, Endereço e HTTPS, No ar. After a failure: "nada muda para você" and other names. The Essencial plan keeps the BrotaSites address. The holding text (BrotaSites is the holder; transfer on request) still waits for the lawyer's review (`docs/legal-compliance.md`).
- **A failure after the registration (E59):** the domain is bought, so the client keeps seeing "Endereço e HTTPS", cannot order another, and gets no notice; the team has the alert.
- **In-site notices (E59):** an order that goes live, or fails before the domain is registered, makes one notice (`domain_active`, `domain_failed`), so the client who waited days learns of it.
- **Tested end to end without network (E59):** `lib/server/domain-orders.test.ts`, "end to end": the simulated registrar, Cloudflare's own classes over its API's answers (check, zone, registration without auto-renewal, Worker, certificate, KV, in that order) and the sandbox, which only calls `/registrar-sandbox/` and stops at "registered".
- **Emails:** one template only (`lib/domains/emails.ts`, a registration that failed: the client picks another name), **not sent**. Owner's rule (2026-12-01): an email only when the client must act; "no ar" and "em andamento" stay on "Meus sites".

### Ready for `live` (E54 PR 4, checked 2026-12-08, read only)

Checked again in Cloudflare's documentation and API schema on 2026-12-22 (E59): the Registrar API is still in beta; it registers "all extensions supported by the dashboard" (premium names are not supported); a registration is billable and not refundable; the only field that can be changed is `auto_renew`. **There is no renew call: Cloudflare renews by auto-renewal**, trying from about 30 days before the expiry until the day before, without promising it works; turning it on any time before the expiry is accepted. So E54's plan holds: it is turned on `renewDaysBefore` (45) days before, only when the hosting is paid. A zone that never becomes active on the Free plan is removed by Cloudflare after 28 days, so a failed registration leaves nothing behind.

Read by Claude Code on 2026-12-08 through the session's Cloudflare access (read calls only; the availability check is "a read-only operation — it does not create, modify, or reserve any domains", official API schema), and in the official API schema the same day. Nothing was registered or turned on: production kept `DOMAINS_REGISTRAR_MODE=off` until 2026-12-22 (`docs/launch-status.md`).

| Check | Result | Source |
| --- | --- | --- |
| `.com` offered by the account's Registrar API | yes: `GET /accounts/{id}/registrar/extensions/com` answers `{name: "com", tld: "com"}` | the account, 2026-12-08 |
| Price of `.com` | USD 11.17 to register and USD 11.17 to renew (`POST .../registrar/domain-check`, test name `brotasites-teste-8421.com`, tier `standard`); under `DOMAINS_MAX_PRICE_USD` (20) | the account, 2026-12-08 |
| Domains already registered in the account | `brotasites.com` only (the sites' own domain) | the account, 2026-12-08 |
| Zones in the account | 2 | the account, 2026-12-08 |
| Limit of registered domains | 500 per account, dashboard and API together | API schema, "Create Registration" |
| Limit of zones per account | **not found** in the docs or the API schema: `maxZones` stays 100, **to verify** | — |
| Registrar token permissions | **not found**: the API schema lists no permission group for the Registrar endpoints (it does for zones: "Zone Zone Edit"; DNS: "DNS Write"; Workers domains: "Workers Scripts Write"). The minimum for `CLOUDFLARE_REGISTRAR_API_TOKEN` is **to verify** when the owner edits the token (Cloudflare dashboard > My Profile > API Tokens) | API schema, 2026-12-08 |
| Billing: a default payment method in the account | the session cannot read Billing (403): the owner checks | — |

**Launch settings** (owner's decision of 2026-12-08, `config/domains.ts`, pinned by `config/domains.test.ts`): `.com` only; `registerWhen: "afterGuarantee"` (the order waits the 7 days of the publishing's guarantee before any spend; the client sees the day it starts); `defaultMaxPerDay: 2` (also set `DOMAINS_MAX_PER_DAY=2` in Vercel). The steps to turn it on are the owner's: `docs/owner-steps.md`, "Managed domains", step 10.

### A domain's life (E51 part 4)

Rules in `config/domains.ts` (`lifecycle`), code in `lib/server/domain-orders.ts` (`lifecycleStep`), migration `20261203000000_domain_lifecycle.sql`. The routine looks at every domain on the air once a day.

- **When it is registered** (`registerWhen`): `payment` (default: the address at once; a withdrawal within the 7 days loses the domain's cost, which registrars do not refund) or `afterGuarantee` (the order waits the guarantee days; nothing spent on a withdrawal).
- **Renewal** (`renewDaysBefore` 45): only when the site's hosting is paid past the domain's expiry (the end of the paid hosting: the publishing's plan months, or the latest `covers_until` of the paid renewals, E54). OpenSRS: `RENEW` (toolkit `ProvisioningRenew`; the answer's new expiry is not described: one year more is recorded, to verify). Cloudflare: the API has no renew call, only `PATCH {auto_renew}`: the order turns it on (Cloudflare charges "up to 30 days before domain expiry"), reads the registration back until `expires_at` moves, then turns it off again. A failed or late renewal alerts the team (`renewal_failed`).
- **Not paid:** in-site notices at 60, 30 and 7 days before the expiry (`domain_renewal_due`, the client has to act), the order shows "Renovação pendente" to the team; `unpaidGraceDays` (30) after the expiry the domain goes off the air (KV, canonical back to the BrotaSites address, zone removed), is not renewed, and the client gets `domain_expired`. Whether each registry still renews within those 30 days, and at what price, is **to verify** per registrar before relying on the grace days.
- **Withdrawal, deletion:** an order not registered yet is cancelled with no call; a registered domain goes off the air and is never renewed (it lapses at its expiry). A registration already asked for settles first. **Suspension** (takedown, offline): nothing changes on the domain; the Worker shows the suspension page on it too.
- **Transfer out** (`transferOut: "on_request"`): neither API gives the transfer code (Cloudflare's schema has no such call; the OpenSRS toolkit was not checked for one), so the team does it in the registrar's panel on the client's request.
- **The team** (`/admin/dominios`): every order, alerts first, with what each alert asks; "Tentar agora", "Alerta resolvido", "E-mail ICANN confirmado" and "Cancelar pedido" (only before any cost), each recorded in `domain_order_events` with who did it; the costs (registered in 30 days, renewed, the yearly renewal of the domains on the air), in USD with the estimate in BRL.

## Domains connected before E59 (E25)

Until E59 a client could connect a domain they already had, through Cloudflare for SaaS on the `BASE_DOMAIN` zone. E59 removed every way to connect one (screens, routes, texts, the domain check). What stays only keeps the existing ones working:

- **Serving:** `domain:<host>` in KV points at the site; `site:<subdomain>` may have `canonicalHost`; the root of a `www` pair redirects to it. The Worker's `*/*` route in `apps/sites-worker/wrangler.jsonc` receives custom hostname traffic. Cloudflare accepts that route only while SaaS is on for the zone: if SaaS is ever turned off, remove the route first, or every deploy fails (code 10022).
- **Watching:** the daily routine (`runDomainRoutine`, inside the keep-alive cron) asks Cloudflare about each one **still waiting to be validated** (an active one is not checked again: if its owner moves the DNS away, someone has to remove it; none was active on 2026-12-22) (`lib/domains/provider.ts`: `GET`/`PATCH`/`DELETE /zones/{zone_id}/custom_hostnames/{id}`), lets it go after 7 days without validation, and clears the domains of deleted sites (`domain_purges`).
- **On the site's page:** one that is active shows as "está ligado a este site", with the contact address to change or remove it. One that never worked shows nothing and does not block the plan's domain: ordering a name removes its record (`orderManagedDomain`), after the name, availability and price checks passed. If the database then refuses the order (the daily cap, for one), the record is gone all the same: it never worked and nobody can finish connecting it.
- **When none is left** (`select count(*) from site_domains where status <> 'removed'` is 0): `lib/server/domains.ts` (the routine), `lib/domains/provider.ts`, `DOMAINS_MODE`, the `CLOUDFLARE_SAAS_*` variables, the `*/*` route and Cloudflare for SaaS can go too.

## Visits (panel step 4, 2026-12-28)

Shown in the team's panel, "Análises" (`/admin/analises`), by day, week and month in São Paulo time. No cookie, no script of a third party, no IP address and no personal data stored.

- **Client sites.** `apps/sites-worker/src/visits.ts` writes one point per page opened to Workers Analytics Engine (binding `VISITS`, dataset `brotasites_visits`): the site's address, the day, whether it is a visit (the person came from outside the site) and one view. Left out: robots and link previews (by the browser's name), prefetches, files, errors, previews of unpublished sites, and whoever comes from the platform or the team's panel. A page the browser shows from its own cache (up to 60 seconds) is not seen.
- **Copied to our database.** The engine keeps three months, so `lib/server/site-visits.ts` saves the last 7 days to `site_visits_daily` in the daily routine and whenever the page opens. It uses the read-only token the panel already has (`CLOUDFLARE_ANALYTICS_API_TOKEN`).
- **The platform.** `components/visit-counter.tsx` tells `POST /api/visita` which page was opened, the origin of the site before it and the link's `utm_source` and `utm_campaign`. The server reduces them to known pages and short plain labels and adds to `visit_daily`. A visitor is counted once a day by a code: SHA-256 of a random secret of the day, the address and the browser. The secret and the codes are deleted on the first visit of the next day, or by the daily routine. The team's own visits are left out.
- **Limits.** Engine, free plan: 100,000 points and 10,000 queries a day, not billed yet (Cloudflare's pricing page, read 2026-12-28). The platform's counter: 500 views per visitor and 3,000 per address a day; 200 labels of a kind a day, the rest under "outros".
- **Compared:** Vercel Web Analytics was left out: it puts Vercel's script in the page and does not cover the client sites.

## Costs

Trigger.dev compute (pricing page and `llms-full.txt`, through search results on 2026-11-12, because this session's network could not open the site, so **to verify** on trigger.dev/pricing):
- `medium-2x`: $0.00017 per second.
- `large-1x`: $0.00034 per second.
- Every run also costs $0.000025.
- Only the seconds the code runs are counted.
- No real run has been timed yet. A guess, to replace with the dashboard's numbers after the first sites: a directions job (3 builds and 6 screenshots) at 2 to 3 minutes is about $0.02 to $0.03, and a build job (a build, the review and its screenshots) about the same. A retry for memory on `large-1x` costs twice as much per second.

Managed domains (E51): each costs the registrar's price, recorded on the order (`price_usd`, `renewal_usd`) from the registrar's own answer at the time, and shown on `/admin/dominios`; no price is fixed here. A domain above `DOMAINS_MAX_PRICE_USD` (default USD 20) is never registered. The Cloudflare zone of each domain is on the Free plan; Workers Custom Domains add no charge per the Workers pricing page as read (to verify on the account). The plan's price (`pricing.ts`) is not changed by any of this.

AI per site (E56): not a hosting cost, but paid per site like one. The estimate and the real spend so far are in `docs/ai-evals/cost-2026-12-11.md` (target US$ 0.70 to 0.90, no ceiling per site since E64); the team reads the month's average on `/admin/custos`.

R2 and Workers: see the table in `CLAUDE.md` (checked on 2026-10-25). The platform (Next.js) runs on Vercel (Pro before charging clients).

Workers KV, from the official pages (developers.cloudflare.com/kv/platform/pricing and /limits) through search results on 2026-10-28, because this session's network could not open the site, so **to verify** in the account:

| Plan | Reads | Writes, deletes, lists | Storage |
|---|---|---|---|
| Free | 100,000 per day | 1,000 per day each | 1 GB |
| Workers Paid ($5/month) | 10 million per month, then $0.50 per million | 1 million per month each, then $5.00 per million | 1 GB, then $0.50 per GB-month |

Limits: values up to 25 MiB, keys up to 512 bytes, 1 write per second to the same key; a write can take up to 60 s to show where the key was read recently. Every site request reads its KV record (and a custom domain reads one more), so reads grow with traffic like Worker requests do: on Free, past 100,000 KV reads a day the reads fail. Move to Workers Paid before the sites near that, as for the Worker itself. Writes are few (one per publish, preview or suspension).

## Not done here

Nothing was deployed and no account was created by Claude Code. Every Cloudflare step is in `docs/owner-steps.md`.

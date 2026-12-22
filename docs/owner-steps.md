# Steps that depend on the owner (accounts and decisions)

Keep this list up to date during the project. Claude Code does not create accounts and does not deploy.

**Start here: `docs/launch-status.md`.** It has every variable the code reads (where to set it, what happens without it), the services and their state, and the order of what is left. `pnpm check:launch` tells you the next action without printing any secret.

## Done (reported by the owner on 2026-11-12, not verified by Claude Code)

- [x] `brotasites.com.br` registered at Registro.br, its DNS there, and the platform on Vercel at `brotasites.com.br`, with the team's area on `admin.brotasites.com.br` (E28).
- [x] Custom SMTP in Supabase with Resend; sign-up tested end to end (E15, step 1 below).
- [x] Supabase migrations applied up to `20261111000000_team_second_factor_switch` (E10, E11, E15, E16, E24, E33; everything in `supabase/migrations/` except `20261105000000_site_domains.sql`, which waits for E25). One admin in `public.admins`. CAPTCHA turned on in Supabase.
- [x] Vercel's Production variables checked (E34), except `TRIGGER_SECRET_KEY`, left out on purpose until the jobs are published.
- [x] `CRON_SECRET` in Vercel and the daily keep-alive (2026-11-02, below).
- [x] Cloudflare: `brotasites.com` registered and its zone active; R2 bucket `brotasites-sites` with its token; KV namespace `brotasites-hosting` (its id and the account id are in `apps/sites-worker/wrangler.jsonc`).
- [x] Anthropic key and the jobs' production variables in Trigger.dev.

## To make site creation work, in order (E35: everything from GitHub, no machine of yours)

Until step 5 is done, the platform keeps site creation closed on purpose (E34): `/criar` says "Estamos preparando a criação de sites", the API answers 503, and the team panel lists the missing Vercel variables. Nothing gets stuck in the queue. The same steps, in Portuguese, are in `docs/launch-status.md`.

1. **GitHub secrets and variable.** Settings > Environments > New environment `production`. Recommended: under "Required reviewers", add yourself, so each publish waits for your approval. In it (`pnpm check:launch --target github` lists the same):
   - Secret `CLOUDFLARE_API_TOKEN`: Cloudflare, My Profile > API Tokens > Create Token > template "Edit Cloudflare Workers"; Account Resources: only your account; Zone Resources: only `brotasites.com`.
   - Secret `CLOUDFLARE_ACCOUNT_ID`: the account id (the same as in `wrangler.jsonc`; as a secret, GitHub masks it in the logs).
   - Secret `TRIGGER_ACCESS_TOKEN`: Trigger.dev, the project > API keys > Production environment > preset "Deploy only" (`tr_prod_…`). A personal access token (`tr_pat_…`, Account > Tokens) also works but ties deploys to your account.
   - Variable `TRIGGER_PROJECT_REF`: the project's `proj_…` ref (under Variables, not Secrets).
2. **DNS in the `brotasites.com` zone.** Two **proxied** records: `A` named `*` and `A` named `brotasites.com` (the root), both to `192.0.2.1`, an address reserved for documentation (RFC 5737). Cloudflare answers before the request would reach it; its docs suggest such reserved addresses (or `AAAA 100::`) for records that only exist to turn the proxy on. The wildcard also covers `previa.` and `www.`. Without these records the Worker's routes exist but no browser reaches them.
3. **Publish.** Both deploys run by themselves since E40 (owner's decision of 2026-11-13: "quero tudo automático"), after each merge to `main` whose CI ends green: "Deploy jobs" when the merge changed `apps/jobs`, `packages/*`, the lockfile, the Node version or its workflow; "Deploy Worker" when it changed `apps/sites-worker`, the lockfile, the Node version or its workflow. The platform deploys itself on Vercel. Either can still be run by hand: GitHub > Actions > the workflow > Run workflow, branch `main`, type `publicar` (to redeploy, or after a failed run). The Worker's deploy sets its routes (`*.brotasites.com/*`, `brotasites.com/*`); the jobs' deploy builds the Playwright image on Trigger.dev's side. There is no workers.dev step: `workers_dev` and `preview_urls` are `false` in `wrangler.jsonc` (E35c), so the Worker answers only on its routes, and the account's workers.dev subdomain, shared with other Workers, is never changed.
4. **`EXPORT_SECRET`, once, in the Cloudflare dashboard** (never through GitHub). The dashboard accepts it only once the Worker exists (step 3): Workers & Pages > `brotasites-sites` > Settings > Variables and Secrets > Add, type Secret, name `EXPORT_SECRET`, the same value as in Vercel (if Vercel has none yet, generate a long random value, for example with a password manager, and use it in both places). Later deploys keep it. Then check `https://previa.brotasites.com/` (the Worker's 404) and `https://brotasites.com/` (redirects to the platform), or `pnpm check:launch --online`.
5. **Vercel, last.** Add `TRIGGER_SECRET_KEY` (the project's production secret key, `tr_prod_…`, Sensitive), check the other generation variables are there (`CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_KV_NAMESPACE_ID`, `CLOUDFLARE_KV_API_TOKEN`, `NEXT_PUBLIC_PREVIEW_ORIGIN=https://previa.brotasites.com`, `EXPORT_SECRET`), and Redeploy once. Site creation opens.
6. **First a simulated generation, then a real one.** With `AI_MODE=simulated` in Trigger.dev, create a test site, choose a direction, approve it in the team's queue: no AI spend. Then set `AI_MODE=live` in Trigger.dev and create another (Trigger.dev's variables apply to new runs; if the jobs still run simulated, run "Deploy jobs" again). `/admin/visao-geral` shows neither a "criação de sites está fechada" notice nor stuck generations. In Trigger.dev, the project > Runs, open the first `site-job` run and check its log: the directions' screenshots (Chromium), the art director's copy (the AI playbooks, read from disk) and the site's `astro build` (Astro and the templates, shipped in the image by `trigger.config.ts`, E35d). A failure there names the missing file or package ("Cannot find module …", "ENOENT …"): send it to Claude Code. The old site "Real Dente" (queued since 2026-10-29) can be restarted from its page with "Tentar de novo", or discarded.
7. **Later:** move to Workers Paid ($5/month) before the sites near 100,000 requests a day: on Free, the Worker and its KV reads fail past that (`docs/hosting.md`, Costs). Request the inclusion of `brotasites.com` in the Public Suffix List, and keep its transfer lock on.

### How to revert

- **Stop publishing from GitHub:** Actions > the workflow > "…" > Disable workflow. They never run on their own anyway: only on a click with `publicar` typed.
- **Revoke the access:** Cloudflare, My Profile > API Tokens > the GitHub token > Delete (or Roll to replace it). Trigger.dev, the project > API keys > the "Deploy only" key > Revoke. Then delete the secrets in GitHub (Settings > Environments > production). Revoking does not take down what is already published.
- **Roll the Worker back:** Workers & Pages > `brotasites-sites` > Deployments > the previous version > Rollback. Client sites do not change: their files and pointers live in R2 and KV.
- **Take the Worker off the air:** delete the two DNS records of step 2, or remove its routes in Settings > Domains & Routes.
- **Roll the jobs back:** Trigger.dev, the project > Deployments > the previous version > Promote. To stop generation at once, remove `TRIGGER_SECRET_KEY` from Vercel and redeploy: the platform goes back to "Estamos preparando a criação de sites" and nothing gets stuck.

## Before real clients

- [x] **Turnstile** (Accounts (E15) step 4 below): on in Supabase since 2026-11-12. Checked by Claude on 2026-12-04: Vercel Production has `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and no `NEXT_PUBLIC_CAPTCHA_MODE`, and the Cloudflare widget `brotasites-plataforma` (managed) covers `brotasites.com.br`, `admin.brotasites.com.br` and `brotasites.com`.
- [ ] **Turn the team's second step back on:** `update public.team_settings set require_second_factor = true;` (Accounts (E15) step 5 below). On 2026-12-04 the team has one member and no authenticator app enrolled: once it is on, the next visit to `/admin` shows the QR code to scan with your phone, so turn it on when you have the phone at hand (Claude can run the command when you ask).
- [ ] Supabase Authentication settings and pt-BR templates (Accounts (E15) steps 2 and 3), if not done yet.
- [ ] Optional: run the 30-business evaluation against the real model (`AI_MODE=live AI_MODEL_ID=claude-opus-5-5 ANTHROPIC_API_KEY=... pnpm --filter @brotasites/ai eval`) and keep the numbers as the baseline. Each full run is about 60 model calls.
- [ ] Blind test before opening sales (`docs/blind-test.md`; the kit was built in E13 and tried with the simulated AI only):
  1. Generate the BrotaSites half with the real model: `AI_MODE=live AI_MODEL_ID=claude-opus-5-5 ANTHROPIC_API_KEY=... pnpm --filter @brotasites/jobs blind-test generate` (10 sites, about one generation each). Optionally add photos you have the right to use (`--photos`).
  2. Commission the hand-made half: one designer (or several) makes the 10 sites from the briefs in `apps/jobs/kit/briefs/`, with the same photos. This is a paid job, at your discretion.
  3. `blind-test assemble`, then show `participantes/` to 10 to 20 people (small business owners and designers) without saying which product is being tested, and record the answers in `chave/respostas.csv`.
  4. `blind-test score`. If the target fails, the report says which pairs lost; invest there (catalog, playbooks, reviewer) and repeat.
- [ ] **Legal review, still pending:** Terms, Privacy, guarantee and refund were never reviewed by a lawyer. Since E59 the pages no longer say so, so this line and `docs/legal-compliance.md` are the only reminders. After the review: `legalReviewed: true` in `pricing.ts` and a new `TERMS_VERSION` (code and database), which asks everyone to accept again. Invoicing with an accountant.
- [x] Email addresses: live since 2026-12-04 15:35 UTC (see "Company e-mail addresses" below): the Cloudflare zone of `brotasites.com.br` is active, Email Routing is on and Vercel and Resend still verify. Left: your partner clicks "Verify email address" in the Cloudflare e-mail (until then the messages reach only you). The site shows the addresses by default; `NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_PRIVACY_EMAIL` and `NEXT_PUBLIC_ABUSE_EMAIL` override them.
- [ ] GitHub settings (Settings > Advanced Security): secret scanning with push protection is already on (checked 2026-12-04); still to turn on: Dependabot alerts and Dependabot security updates (Claude's GitHub access cannot change them) (free on public repositories; check the plan if the repository becomes private). CI also scans for secrets with gitleaks and audits dependencies on every push.
- [ ] External pentest before selling.
- [ ] Check INPI before investing in the brand.
- [ ] Decide the repository's visibility: the master plan assumes a private repository, and `tiagoosm/brotasites` is public. Adapted React Bits code (`side-rays.tsx`, `vine-trail.tsx`) is visible while it is public.
- [ ] Later, once everything is stable on HTTPS: decide on the HSTS preload list (`docs/security.md`).

## Before charging

- [ ] Vercel Pro (the Hobby plan is for non-commercial use only).
- [ ] Payments with Stripe: the steps (a) to (h) below. Until (a) and (b), leave `PAYMENTS_MODE` empty in production; `stub` works only outside production, for testing.

## Payments with Stripe (E53)

Decision of 2026-12-04: Stripe replaces Asaas. Card and Pix on Stripe's hosted Checkout, in pt-BR; a payment counts only when Stripe's signed webhook confirms it. The code is done (E53 PRs 1 to 4). Nothing charges anyone until the steps below, and nothing charges real money until step (e). Checked in Stripe's documentation on 2026-12-06 (docs.stripe.com `/payments/pix`, `/payments/pix/accept-a-payment`, `/payouts`, `/acceptable-verification-documents`); anything not found there is marked "to verify".

Never paste a key or a webhook secret in a chat, an issue or a commit: they go only into Vercel's fields, marked Sensitive.

**(a) Test keys in Vercel (test mode first).**
1. dashboard.stripe.com > make sure the switch at the top says **Test mode** (or open a Sandbox) > **Developers** > **API keys**.
2. Copy the **Secret key** (`sk_test_…`). A restricted key (`rk_test_…`) also works if it can write Checkout Sessions and Refunds and read PaymentIntents, Charges and Balance transactions (permission names to verify on Stripe's page).
3. vercel.com > project `brotasites` > **Settings** > **Environment Variables** > **Add**: `STRIPE_SECRET_KEY` = the key, environments **Production** and **Preview**, **Sensitive** > **Save**.
4. Add `PAYMENTS_MODE` = `stripe` (Production and Preview). Do not set `STRIPE_LIVE` yet.
5. Do step (b) before redeploying: without `STRIPE_WEBHOOK_SECRET` the platform keeps payments closed (the panel's Saúde says which variable is missing).

**(b) The webhook endpoint and its secret.**
1. Still in test mode: **Developers** > **Webhooks** (or **Workbench** > **Webhooks**) > **Add destination** / **Add endpoint**.
2. URL: `https://brotasites.com.br/api/payments/stripe/webhook`. Exactly this host: `www.` and the old Vercel address redirect, and Stripe does not follow redirects.
3. Payload style: **Snapshot** (in Portuguese, "Instantâneo"), never **Thin** ("Leve"). The platform reads the whole event; a thin event is a short notice that Stripe's library refuses, so every delivery fails with 400 although the secret is right (found on 2026-12-17: the log line `[stripe/webhook] signature refused` reads `"reason":"sdk-refused"` with a body of a few hundred bytes). If the existing destination does not let you change the style, create a new one.
4. Events (select only these seven): `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `charge.refunded`, `charge.dispute.created`, `charge.dispute.closed`.
5. Save, open the endpoint, **Reveal** the **Signing secret** (`whsec_…`) and put it in Vercel as `STRIPE_WEBHOOK_SECRET` (Production and Preview, Sensitive).
6. Vercel > **Deployments** > the latest production deploy > ⋯ > **Redeploy**.
7. Check: Painel > Sistema > Saúde shows payments as Stripe in test mode, with nothing missing.

**(c) Card and Pix in the Dashboard.**
1. **Settings** > **Payments** > **Payment methods** (dashboard.stripe.com/settings/payment_methods), in test mode: turn on **Cards** and **Pix**. Boleto may stay on or off: the code leaves it out of the Checkout (`excluded_payment_method_types`) until `boletoEnabled` in `pricing.ts`.
2. Repeat in live mode after step (d): the test and live settings are separate (to verify on the page; if Stripe shows one shared list, nothing to repeat).
3. Pix limits from the docs: at least R$ 0,50; by default at most the BRL equivalent of US$ 3,000 per payment, enough for any plan (at most R$ 497). Pix is not available to some business categories (medical, pharmacies, insurance, gambling and a few others): a website builder is not on the list.
4. **Settings** > **Business** > **Public details**: the name customers see (BrotaSites), the support email and phone.

**(d) Activate the live account in Brazil.**
1. Dashboard > **Activate payments** (or **Complete your profile**). Stripe asks for the business (CNPJ and legal name), the representative (name, date of birth, CPF matching the ID document), a Brazilian bank account in the company's name for payouts, and the website (`https://brotasites.com.br`; Stripe's activation requirements for the site, such as showing what is sold, the price, the refund policy and contact details, are to verify on Stripe's activation page).
2. Identity documents: color photo or the original PDF, not a screenshot, not expired, the CPF and the full name matching what was typed (Stripe's verification documents page, Brazil).
3. **To verify with Stripe before starting:** whether your company type is accepted (for example MEI, ME or LTDA) and which CNAE/MCC fits a website builder. Ask Stripe's support in the Dashboard (**Help** > **Contact support**) with your company type; write the answer here.
4. Two-step verification on the Stripe account (Settings > Personal details > Two-step authentication) and a second administrator if someone else should see payments.

**(e) Switch to live keys (only after (d) is approved, and only with this list done).**
1. Live mode: **Developers** > **API keys** > Secret key (`sk_live_…`).
2. Live mode: create the same webhook endpoint as in (b), with the **Snapshot** payload style (live endpoints are separate), and copy its own `whsec_…`.
3. Vercel, **Production only**: replace `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` with the live values, and add `STRIPE_LIVE` = `on`. Keep the test values on **Preview**: a live key is refused outside production, and without `STRIPE_LIVE=on` it is refused in production too, so a pasted key alone never charges anyone.
4. Redeploy production. Saúde now shows Stripe in live mode. Revenue (`/admin/receita`) and Serviços start counting from the first live payment; test payments never count.
5. Turn on the daily reconciliation, if not done yet: `PLATFORM_CRON_URL` and `CRON_SECRET` in Trigger.dev (Team panel, PR 3, step 2).

**(f) One small real payment, then refund it.**
1. The low price for this test is the test price (E58, below): while it is set, every plan charges R$ 1. Never edit prices in production by hand.
2. With your own account, create a site, approve it and pay with your own card. Check: the site publishes, Meus sites shows it paid, the payment appears in Stripe (live) and in `/admin/receita`.
3. In the admin, the site's page > "Desistência e reembolsos": open a withdrawal as the client would (Meus sites > the site > "Desistir da compra"), then **Reembolsar na Stripe** > **Confirmar**. Check: the status reads refunded, Stripe shows the refund, the client sees the notice, and the next day's reconciliation shows nothing in Hoje.
4. Repeat with Pix from your bank app (live Pix needs a Brazilian bank account with Pix).
5. Write the date and the result in `docs/launch-status.md` ("Stripe end-to-end test").

**Test price (E58, 2026-12-17; reverted 2026-12-21).** Done: the owner's real R$ 1 payment (Completo, Pix) was confirmed on 2026-12-18 and the site went live; `testPrice` is `null` again in the three plans, so the normal prices are charged. If a test price is ever needed again, the rules below apply. While it is set:
- The server charges R$ 1 for any plan, and the site's payment screen shows "Preço de teste. O preço normal do plano é R$ …". The home page, the terms, the help and the renewals keep the normal prices; a renewal is not affected.
- The team panel shows "Preço de teste ativo" at the top of every page, and `pnpm check:launch` prints a warning first.
- **Stripe is already in live mode in production (since 2026-12-08, step (e) and `docs/launch-status.md`).** So once this change is deployed, every real client pays R$ 1 for any plan until it is reverted. Make the test right after the deploy and revert right after it. Stripe's minimum charge in BRL is R$ 0,50 for cards (docs.stripe.com/currencies, "Minimum charge amount by currency") and for Pix (docs.stripe.com/payments/pix, "Transaction limits"), checked on 2026-12-17, so R$ 1 is accepted.
- The 7-day withdrawal refunds the R$ 1 like any payment (step (f) 3). Stripe's fee on the payment is not returned (to verify on the pricing page).
- To revert, before real clients: ask Claude for a pull request that puts `testPrice: null` back in the three plans (`testPrice: 1, // TEMPORÁRIO (E58)…` becomes `testPrice: null,`) and turns the test in `apps/platform/src/config/pricing.test.ts` back to the normal prices. Payments already recorded keep their amount (a paid R$ 1 refunds R$ 1). A pending payment recorded at another price is never charged: the checkout refuses it ("O preço deste plano mudou…") and the client approves again, which records today's price.

**(g) Invoices (nota fiscal), with the accountant.** Stripe does not issue a Brazilian nota fiscal for your sales. Decide with the accountant how to issue the NFS-e for each sale (R$ 197, 297 or 497 by plan, and the renewals) (your city's system or an issuing service), which CNAE and tax regime apply, and whether Stripe's fees are invoiced to you (to verify with Stripe). Nothing in the platform issues invoices yet; if it should, it is a new step.

**(h) Payouts and cash flow.**
1. From Stripe's docs: in Brazil payouts are always automatic and daily (no manual payouts); Pix settles in up to 2 business days (T+2). The card settlement time for Brazilian accounts was not found in the docs: **to verify** in the Dashboard (**Settings** > **Payouts**) once the account is live, and write it here.
2. Fees: Pix and card fees for Brazil are on stripe.com/pt-br/pricing; confirm in your account before fixing final prices (`CLAUDE.md`, open question). The panel's revenue uses the net amount Stripe reports for each payment.
3. Refunds come out of the Stripe balance: keep enough there for the 7-day withdrawal window (a refund is the full amount paid, up to R$ 497; Stripe's fee on the original payment is not returned to you, to verify on the pricing page).
4. A dispute takes the money from the balance while it lasts. Card disputes can be answered in the Dashboard; Pix disputes cannot be contested (Stripe's docs). Both show in Hoje.

## Managed domains (E51, the plans' own domain)

Nothing real runs until these steps; the code uses simulated hosting and registration (`DOMAINS_HOSTING` and `DOMAINS_REGISTRAR_MODE` empty). Part 1 of E51 (hosting):

1. **Confirm in the Cloudflare account** the limit of zones per account and the rate of zone creation (not found in the docs on 2026-12-01). Then set `maxZones` in `apps/platform/src/config/domains.ts`.
2. **API token** for the account with Zone Edit, DNS Write and Workers Scripts Edit (names from Cloudflare's permissions page, to verify when creating it). Put `CLOUDFLARE_ZONES_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` and `DOMAINS_HOSTING=cloudflare` in Vercel (server only, Sensitive) only when the registrar (E51 part 2) is set up too.
3. **After the first real managed domain is active, run "Deploy Worker" once and check the domain still opens.** The docs do not say whether `wrangler deploy` removes Workers Custom Domains created by the platform; if it does, the daily routine attaches them again (E51 part 2) and the deploy workflow needs a step for it.

Part 2 of E51 (registering), in this order; **`DOMAINS_REGISTRAR_MODE=live` is the very last step**, it is what spends money:

4. **Apply the migration** (done: applied by Claude Code on 2026-12-01 at the owner's request, and the checks of `supabase/tests/domain_orders.sql` passed in production, rolled back) `supabase/migrations/20261202000000_domain_orders.sql` (after `20261201000000_plans.sql`) and run `supabase/tests/domain_orders.sql` first: it must end with "ALL CHECKS PASSED". Until then the routine does nothing (the route answers 503) and nothing breaks.
5. (done: created by Claude Code in Vercel on 2026-12-02 from the owner's data, Sensitive, Production only, checked with the platform's own validator) **The holder's data** in Vercel (server only, Sensitive): `DOMAIN_REGISTRANT_CNPJ`, `_ORGANIZATION` (razão social), `_FIRST_NAME`, `_LAST_NAME` (the person who answers for the domains), `_ADDRESS`, `_CITY`, `_STATE` (UF), `_POSTAL_CODE` (CEP), `_PHONE` (+55…), `_EMAIL` (an inbox the team reads: ICANN verification emails arrive there). Checked at start: the logs name any wrong variable.
6. **Cloudflare Registrar:** in the account, a billing profile with a default payment method and the Registrar agreement accepted (dash > Domains > Registrations); a token with Registrar permissions (name not found in the docs: to verify) as `CLOUDFLARE_REGISTRAR_API_TOKEN`. Confirm the price of `.com` there (done on 2026-12-02: USD 11.17 the first year, under the USD 20 default of `DOMAINS_MAX_PRICE_USD`).
7. **Not needed now** (owner's decision of 2026-12-02: the plans' included domain is `.com` only, at the Cloudflare Registrar; a client's own `.com.br` is connected instead, "Client domains" below). The OpenSRS API only answers IP addresses whitelisted in its panel, which Vercel's functions do not have without a paid static IP; kept here for the day `.com.br` is offered. **OpenSRS** (reseller account, for `.com.br`): create it, fund the balance, and get the API key; first in the **test environment** (`OPENSRS_HOST=horizon.opensrs.net`) to check the fields marked "to verify" in `docs/hosting.md` (price, order status, `.com.br` contacts). Ask OpenSRS whether `.com.br` needs anything beyond the CNPJ. Then `OPENSRS_USERNAME`, `OPENSRS_API_KEY`, `OPENSRS_HOST=rr-n1-tor.opensrs.net`.
   The two tokens (`CLOUDFLARE_ZONES_API_TOKEN`, `CLOUDFLARE_REGISTRAR_API_TOKEN`) were put in Vercel by the owner on 2026-12-02 (Sensitive, Production only); `CLOUDFLARE_ACCOUNT_ID` was already there.
8. **Set the locks:** `DOMAINS_MAX_PER_DAY` (default 2 since E54) and `DOMAINS_MAX_PRICE_USD` (default 20). Part of step 10 (d).
9. **How often the routine runs:** done (E54 PR 3). Trigger.dev's `domain-orders` task calls `GET /api/cron/domain-orders` every 15 minutes; the owner confirmed `CRON_SECRET` and `PLATFORM_CRON_URL` in Trigger.dev Production on 2026-12-08. The task starts with the automatic deploy of `apps/jobs` to Trigger.dev after this PR reaches `main` (`.github/workflows/deploy-jobs.yml`).
9b. **Test with Cloudflare's sandbox** (owner's decision of 2026-12-02), while the platform takes no real payments:
    - **First, one call only, with the owner's OK:** one sandbox registration of a test name. The owner then opens Cloudflare **Billing** and confirms nothing was charged. The API's description of the sandbox mirror does not say "billable" like the real one does, but it does not say "free" either: to confirm on the account.
      Done by Claude Code on 2026-12-02 at the owner's OK: `brotasites-teste-8421.com` at the sandbox answered `succeeded` at once (status `active`, expiring 2027-12-02, auto-renewal off). Read back afterwards: the real registrar does not have it (404) and still offers it as available (USD 11.17), so nothing real was registered. The workflow's `links` point to `/registrar/` paths, not `/registrar-sandbox/`; the code reads through its own base path, so this does not matter. Waiting: the owner checks **Billing**. On 2026-12-08 Claude Code read the account's registrar list: only `brotasites.com` (the platform's own domain) is there, so no test domain was registered for real. The session's Cloudflare access cannot read Billing (403), so the owner's look at **Billing** is still the final check.
    - Then `DOMAINS_REGISTRAR_MODE=sandbox` in Vercel (Production) and a redeploy. Leave `DOMAINS_HOSTING` empty. The plans offer the domain; a test order goes through check and registration at the sandbox and **stops at "registered"** (`sandbox_registered`): no zone, address, DNS or HTTPS is set up for it (the sandbox's domains do not exist on the internet; those parts are tested with the first real client).
    - Test orders are stored as `cloudflare_sandbox` and are never sent to the real registrar, even after the mode changes. They stay out of the costs. In the admin's "Domínios" tab, cancel them after the test (allowed at any state for test orders).
    - Then clear `DOMAINS_REGISTRAR_MODE` (or set it back to empty) and redeploy.
      Done by Claude Code on 2026-12-08, at the owner's request, as soon as Stripe live mode was turned on: `DOMAINS_REGISTRAR_MODE=off` in Vercel (Production) and a redeploy. Any value other than `live` or `sandbox` turns automated registration off, so the plans offer connecting the client's own domain (E25).
    - The migration `supabase/migrations/20261204000000_domain_registrar_sandbox.sql` must be applied first (done: applied by Claude Code on 2026-12-02).
10. **Turning on automatic registration (`live`), in this order** (E54 PR 4; the system is ready and still `off`; the read-only checks of 2026-12-08 are in `docs/hosting.md`, "Ready for `live`"). Nothing here is done by Claude Code without your OK:
    - (a) **Payment method in Cloudflare:** dash.cloudflare.com > Manage Account > Billing > Payment info: a default card. Each `.com` costs USD 11.17 a year (read on 2026-12-08), and "all successful domain registrations are non-refundable" (Cloudflare's API schema, "Create Registration").
    - (b) **The holder's data in Vercel** (you fill them in; never in chat, never in the repository): Settings > Environment Variables, Production, Sensitive, every `DOMAIN_REGISTRANT_*` listed in `.env.example`. The server checks them at start: wrong data makes the order wait with an alert, never register.
    - (c) **A monitored inbox** for the holder's email (`DOMAIN_REGISTRANT_EMAIL`): ICANN requires the holder to confirm a link sent after each `.com` registration; an unconfirmed domain can be suspended (the exact deadline is **to verify** with Cloudflare). The team is told after 3 days (`verificationAlertDays`).
    - (d) **Variables in Vercel (Production), then one Redeploy** (pages built at deploy time read them): `DOMAINS_REGISTRAR_MODE=live`, `DOMAINS_HOSTING=cloudflare`, `DOMAINS_MAX_PER_DAY=2`, `DOMAINS_MAX_PRICE_USD=20`. Also check the tokens: `CLOUDFLARE_REGISTRAR_API_TOKEN` (Registrar permission, name to verify) and `CLOUDFLARE_ZONES_API_TOKEN` (the API schema names the groups "Zone Zone Edit", "DNS Write" and "Workers Scripts Write"; the dashboard's labels may differ).
    - (e) **One real test domain, on a site of your own** (Completo or Premium plan), watched until "No ar": the order waits the 7 days of the guarantee, then registration, zone, nameservers, certificate, the bare domain and `www`. Claude Code can follow each step in `/admin/dominios` and the order's events.
    - (f) **Check the cost** in `/admin/dominios` (the order's cost) and in the costs panel (the month's domains).
    - (g) **Only then open it to clients.** Until (e) and (f) are done, keep the site you test with as the only order: the daily cap (2) limits the risk, but does not replace watching it.

Part 4 of E51 (the domain's life):

11. **Apply the migration** (done: applied by Claude Code on 2026-12-02 at the owner's request; the checks of `supabase/tests/domain_lifecycle.sql` passed in production, rolled back) `supabase/migrations/20261203000000_domain_lifecycle.sql` (after the domain orders one) and run `supabase/tests/domain_lifecycle.sql` first.
12. **`registerWhen`:** decided (owner, 2026-12-08, E54): `afterGuarantee`. The domain is registered only after the 7 days of the guarantee, so a withdrawal costs nothing; the client sees the day the registration starts.
13. **Confirm with each registrar** whether a domain can still be renewed in the 30 days after it expires, and at what price (`unpaidGraceDays`), and how to get a transfer code for a client who asks (done by hand in the registrar's panel).
14. **Renewal payment:** done (E54 PRs 1 and 2, merged 2026-12-08). The client renews the hosting from the site's page (Stripe, card or Pix); the domain is renewed only when the hosting is paid past its expiry.

## Client domains (E25, optional, after launch)

Included in the price and optional. The code runs against a simulated hosting (`DOMAINS_MODE=simulated`, development only); the calls to Cloudflare for SaaS are written and have never been run. To turn it on:

1. **Cloudflare for SaaS** on the `BASE_DOMAIN` zone (after the Worker is published, "To make site creation work" above): in the zone, SSL/TLS > Custom Hostnames, enable it; create the fallback origin `clientes.brotasites.com` with an originless record (`AAAA 100::`, proxied) and set it as the fallback origin (Cloudflare's "Workers as your fallback origin", checked 2026-12-01). (Done by the owner on 2026-12-02: SaaS enabled, `clientes.brotasites.com` created and set as the fallback origin.) The Worker's `*/*` route in `apps/sites-worker/wrangler.jsonc` catches the clients' domains; Cloudflare accepts it only while SaaS is on (without it every "Deploy Worker" fails with code 10022, as from 2026-12-01 to 2026-12-02), so if SaaS is ever turned off, remove that route first. Each deploy sets the routes from that file, so the dashboard cannot hold it. Clients add one CNAME (automatic HTTP validation, E51).
2. (Done by the owner on 2026-12-02: the token, the four variables in Vercel and a Redeploy. Not tested with a real domain yet, by the owner's choice: **the first client who connects a domain is the test**; watch it to the end with Claude Code.) **API token** with the least permission for custom hostnames on that zone only (Cloudflare's docs name "SSL and Certificates: Edit"; **to verify** when creating it). Put `CLOUDFLARE_SAAS_ZONE_ID`, `CLOUDFLARE_SAAS_API_TOKEN`, `CUSTOM_DOMAIN_TARGET=clientes.brotasites.com` and `DOMAINS_MODE=cloudflare` in Vercel (server only), plus the KV variables if not there yet. Never `simulated` in production.
3. **Apply the migration** `supabase/migrations/20261105000000_site_domains.sql` (done: applied by Claude Code on 2026-12-01, as the domain orders need it; without its `notifications_kind_check` step, because production already had a newer list that includes `domain_active` and `domain_failed`).
4. **Confirm in the account** that 100 custom hostnames are included and the price of each extra one (official docs, 2026-11-05: 100 included on Free, Pro and Business, then $0.10 a month each, up to 50,000; **to verify**). The team panel (`/admin/limites`) shows "Domínios de clientes: N de 100 incluídos" and warns from 80. Past 100, each new domain costs at Cloudflare; the yearly renewal covers it. If the account answers "quota" (error 1405), Cloudflare's sales team allocates more.
5. **Legal review** of the Terms: the connection is included; registering and renewing the domain are the client's; BrotaSites is not responsible for an expired domain or a registrar's failure (review pending).
6. **Decide** whether the team helps clients with their DNS, and whether that help is paid. Today the page only gives the step by step and promises no help.

## Testing before launch: CAPTCHA off

Kept as a reference only. On 2026-11-12 the owner reported the CAPTCHA on in Supabase, which means this setup must already be gone: with `NEXT_PUBLIC_CAPTCHA_MODE=off` the pages send no CAPTCHA token, and a Supabase project that requires one refuses sign-in and sign-up.

- `NEXT_PUBLIC_CAPTCHA_MODE=off` in Vercel turns the platform's CAPTCHA off on purpose, also in production; it only works while Supabase's CAPTCHA protection is off too. The platform's own rate limits keep working (they need `SUPABASE_SECRET_KEY`).
- With Turnstile on: `NEXT_PUBLIC_TURNSTILE_SITE_KEY` in Vercel, `NEXT_PUBLIC_CAPTCHA_MODE` deleted, the secret key in Supabase ("Accounts (E15)", step 4).

## Dashboard (E16)

1. **Migration** (done: applied, per the owner on 2026-11-12). Apply `supabase/migrations/20261031000000_notifications.sql` after the accounts migration (SQL Editor, the whole file, Run), then run `supabase/tests/notifications.sql`: it must end with "ALL CHECKS PASSED".
2. Nothing else to configure: the dashboard and the notices use the existing session, tables and limits. Notices read more than 90 days ago are removed by the database itself, whenever the same person gets a new notice (no scheduled job needed).

## Accounts (E15)

In this order. Nothing here was done by Claude Code; values marked "to verify" were not checked in the official pages from this session (supabase.com and resend.com were out of the session's network; Supabase facts come from its documentation search).

1. **Email sending** (done with Resend, per the owner on 2026-11-12). Register the platform's domain and set up a custom SMTP for Supabase (suggestion to verify: Resend). In the provider: verify the domain with SPF, DKIM and DMARC records, use a sender like `nao-responda@<domain>`, turn **off** link and open tracking (it rewrites the confirmation links). Then in Supabase, Authentication > Emails > SMTP Settings, enter the provider's SMTP host, user and password. Send a test to Gmail, Outlook and Hotmail and check it lands in the inbox. Prices and sending limits of the provider: to verify on its pricing page. With a custom SMTP, Supabase's own limit for auth emails starts at 30 new users per hour (Supabase production checklist) and can be raised in Authentication > Rate Limits.
2. **Supabase Authentication settings:**
   - Providers > Email: **Confirm email** on (accounts confirm before the first sign-in; decision of 2026-10-29 below); **Secure email change** on (both addresses confirm); minimum password length 8; turn on **leaked password protection** (Authentication, "Leaked password protection", checked against HaveIBeenPwned) if the plan offers it (to verify: it may need a paid plan). E26 (2026-11-09): the platform itself does not call any leaked-password service; deciding whether to check new passwords against one stays with the owner. E27 (2026-11-09): the platform's only requirement is now 8 characters (the kinds of character only raise the strength meter; `docs/security.md`). Set Supabase's minimum length to 8 and leave "Password requirements" on "No required characters", so Supabase never refuses a password the form accepts. With common passwords no longer refused, leaked-password protection matters more.
   - Anonymous sign-ins: off. Phone sign-in: off.
   - Email OTP / link expiry: 3600 seconds or less (Supabase recommends 1 hour at most); the links are single-use.
   - URL Configuration: Site URL = the platform's address; Redirect URLs = only `https://<platform domain>/auth/confirm**` (and `http://localhost:3000/auth/confirm**` in development). Nothing on `BASE_DOMAIN`.
   - Rate Limits: keep the defaults (one email per address per 60 s for sign-up confirmation, links and resets; 30 auth emails per hour with a custom SMTP, raise when needed) and turn on **IP address forwarding**, then set `SUPABASE_FORWARD_IP=true` in Vercel. The platform adds its own limits per IP and per email (`apps/platform/src/lib/server/rate-limit.ts`): sign-up 5 per IP and 3 per email per hour; password sign-in 30 per IP and 10 per email per 15 minutes; links, resets and resends 10 per IP and 5 per email per hour; account changes 30 per IP and 10 per email per hour.
   - Sessions: optional, on paid plans only (to verify): an inactivity timeout.
3. **Email templates (pt-BR)**, Authentication > Emails > Templates: paste the files of `docs/email-templates/` (Confirm signup: `confirm-signup.html`; Reset Password: `reset-password.html`; Change Email Address: `change-email.html`) with the subjects written at the top of each file. They link to `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=...&redirect_to={{ .RedirectTo }}`. To verify in the dashboard: with Secure email change on, which token variable the message to the new address uses (the template may need `{{ .TokenHashNew }}` there).
4. **Turnstile.** In Cloudflare, Turnstile > Add widget, for the platform's domain (and `localhost` for development), mode "Managed". Put the **site key** in Vercel as `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and leave `NEXT_PUBLIC_CAPTCHA_MODE` empty in production. Put the **secret key** only in Supabase, Authentication > Bot and Abuse Protection > Enable CAPTCHA protection (the path in Supabase's CAPTCHA guide), provider Cloudflare Turnstile. Turnstile's free plan and limits: to verify on Cloudflare's pricing page. In production without a site key the account routes refuse to work on purpose.
   - **Hostnames (E44).** In the widget's Hostname Management, list `brotasites.com.br` and `admin.brotasites.com.br` (the team signs in there). The site key in Vercel and the secret in Supabase must come from **the same widget**. After changing any `NEXT_PUBLIC_` variable in Vercel, make a **new deploy**: those values are written into the code at build time.
   - **When sign-in says the check failed (E44).** Since E44 the pages show what went wrong next to the widget ("Tentar de novo"), and the browser's console shows `[turnstile] <código>`. The team panel (`/admin/visao-geral`) shows the line "Verificação anti-robô (Turnstile)" with the mode and the key's format (never the key). Error codes from Cloudflare's table (`turnstile/troubleshooting/client-side-errors/error-codes`, read 2026-11-17):

     | Symptom | Likely cause | What to do |
     |---|---|---|
     | No widget, sign-in refused; console `[turnstile] 110200` | The domain is not in the widget's hostnames | Cloudflare > Turnstile > the widget > Hostname Management: add `brotasites.com.br` and `admin.brotasites.com.br` |
     | Console `110100`, `110110` or `400020` | Site key wrong or from another widget | Copy the site key of the right widget into `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (Vercel, Production), then a new deploy |
     | Console `400070` | The widget is disabled | Enable it in Cloudflare (or create a new one and update both keys) |
     | The widget works, but the page says "A verificação expirou ou foi recusada" every time | Supabase refuses the token: its secret belongs to another widget | Supabase > Authentication > Bot and Abuse Protection: the secret key of the same widget as the site key |
     | A change in Vercel had no effect | `NEXT_PUBLIC_` variables are read at build time | Make a new deploy after any change |
     | No widget, no error, the team panel says "Desligada" | `NEXT_PUBLIC_CAPTCHA_MODE=off` left in Vercel | Delete the variable, then a new deploy |
     | "Não conseguimos carregar a verificação…", console `[turnstile] script` or `200500` | An ad blocker or the network blocks `challenges.cloudflare.com` | On the visitor's side: allow the site in the blocker or try another network; nothing to change on ours |
     | Console `200100` | The device's clock is wrong | On the visitor's side: fix the date and time |
     | `pnpm check:launch --target vercel` says "chave de teste" | A Cloudflare test key (`1x…`, `2x…`, `3x…`) in production | Use the production widget's site key (`0x…`) |

5. **Two-step verification for the team: off for now; turn it back on before accepting real clients.** (E33, owner's decision of 2026-11-11.) The migration `supabase/migrations/20261111000000_team_second_factor_switch.sql` was applied to the production project on 2026-11-11 at the owner's request (recorded in Supabase as `team_second_factor_switch`); it created `public.team_settings` with the second step off. While it is off, use a long, unique password for the team account and keep at most one or two rows in `public.admins`. To turn it back on: `update public.team_settings set require_second_factor = true;` (nothing else). When it is on, the rest of this step applies: TOTP is on by default in Supabase (Authentication > Multi-Factor). Make yourself an admin (E11 step), sign in, open `/admin`: the panel asks to turn on an authenticator app (QR code) and, from then on, the code at every sign-in. `/admin` refuses sessions without the second step (the database's `is_admin()` checks `aal2`). Keep the key shown under the QR code in a safe place to restore the app.
6. **Migration** (done, per the owner on 2026-11-12). Apply `supabase/migrations/20261030000000_accounts.sql` after the E10 and E11 ones, then run `supabase/tests/accounts.sql` (and the other files of `supabase/tests`) in the SQL editor: each must end with "ALL CHECKS PASSED". Existing accounts get an empty profile: they are asked for their name and to accept the terms at /conta.
7. **Jobs.** Covered by the Trigger.dev deploy (step 4 of "To make site creation work"): it includes the `site-purge` task that removes deleted accounts' sites from R2 and KV.
8. **Terms and privacy: legal review.** `/termos` and `/privacidade` are provisional (version `2026-11-draft`, with the withdrawal rule of E43, no longer marked on the pages since E59). After the lawyer's review, publish the new text with a new version in `TERMS_VERSION` (`src/lib/auth/schemas.ts`) and in `private.current_terms_version()` (a new migration): everyone is asked to accept again at /conta.

## Supabase keep-alive (2026-11-02)

- Done for you: `CRON_SECRET` was created in Vercel (production, sensitive) and a daily Claude scheduled task checks the database; see `docs/hosting.md`, "Keeping Supabase awake".
- After this merges, Vercel deploys the cron with the next production deployment. You can check it in Vercel > the project > Settings > Cron Jobs (it lists `/api/cron/keep-alive`), and run it once from there.
- Supabase still emails a warning about a week before pausing; if one ever arrives, open the project in the Supabase dashboard once and tell me.

## UX laws (E22)

The audit is in `docs/ux-audit.md`. These items wait on you:

- **CEP lookup (Tesler):** filling city and state from the CEP needs a lookup service (for example ViaCEP or BrasilAPI; terms and limits to verify). Choose one, or keep typing them in.
- **Time estimate (Parkinson):** the home page has no "leva uns N minutos" because there is no measured figure and the project never invents numbers. After the first real clients, the time can be measured and stated.
- **"Site no ar" (peak-end):** today it says "Seu site está no ar.". A warmer end is proposed for your OK: "Seu site está no ar. Compartilhe o endereço com seus clientes." plus the address.
- **Generated sites:**
  - Show the floating WhatsApp button only after the hero's button leaves the screen, so the first screen shows the action fewer than 3 times.
  - Cap "Sobre" paragraphs at 25 words.
  - Both go through the catalog cycle (E6/E11) if you approve.

## Cost limits and team panel (E24)

1. **Migration:** done on 2026-11-04 (applied by Claude Code at the owner's request, as `cost_and_admin`), after checking every table, column and constraint it uses.
2. **Legal review:** Terms and Privacy now say that unpaid sites idle for 30 days are deleted (with warnings on the dashboard), that the team can see account data for support, and that the cost of each AI call is measured. Still waiting for the legal review.
3. **Exchange rate:** the panel's estimates in reais use R$ 5,50 per dollar, marked "to verify" in `apps/platform/src/config/limits.ts` (`usdToBrl`). Update the rate and `checkedOn` when you check it; it is never used for a price.
4. **Email warning (future):** the deletion warning is in-site only, because this round sends no notification emails. When an email provider is chosen, a warning email 7 days before is the natural next step.
5. **Daily AI budget:** the panel reads `AI_DAILY_BUDGET_USD` (default US$ 20) and `AI_BUDGET_ALERT_RATIO` (default 0.8). Set them in Vercel and in the jobs' environment if you want other values.

## AI measurement and a model per task (E56)

1. **Migration** `20261217000000_ai_measurement.sql`: applied by Claude Code right after the merge, before you approve the jobs deploy. If the jobs run first, the per-site ceiling is simply skipped (it logs a warning) until the migration is in.
   Merging turns the per-site ceiling on (US$ 2 by default); the models per task change nothing until you set their variables.
2. **Run the evaluator once** (costs real money, at most US$ 15): in the Trigger.dev dashboard, open the task `ai-eval`, "Test", and run it with the payload `{}` (the three current models, every business, cap US$ 15). For a cheaper trial use `{"businesses": 3, "capUsd": 3}`. It takes about 30 to 60 minutes. Nothing runs on its own: the task has no schedule.
3. **Read the result:** tell Claude Code it finished; it reads the report from `ai_eval_runs` and commits it to `docs/ai-evals/`, with the recommendation per task.
4. **Set the models** in the jobs' environment (Trigger.dev, production) as the report recommends, for example `AI_MODEL_DIRECTIONS`, `AI_MODEL_COPY`, `AI_MODEL_REPAIR`, `AI_MODEL_CRITIC_FINAL`. Unset variables keep using `AI_MODEL_ID`, so you can set one at a time. Redeploy the jobs after changing them.
5. **Ceiling per site:** `AI_MAX_COST_PER_SITE_USD` (default 2) in the jobs' environment, if you want another value. The Custos panel warns when the average per site passes US$ 1.20.
6. **Follow it on the panel (E56 PR 8, nothing to set):** "Custos" says whether the month's average per site is below, within or above the target (US$ 0.70 to 0.90); "Qualidade › IA e gosto" shows the critic's scores, the review incidents, the variety and the evaluator's runs. Until step 2 runs, the cost per site is an estimate (`docs/ai-evals/cost-2026-12-11.md`: about US$ 0.31 for a typical site, US$ 0.59 for a busy one, all on claude-opus-5-5); tell Claude Code after the first real sites to replace it with the measurement.

## Decisions to review

- **E59 PR 5, changes after the plan's period:** the site's page shows until when changes are included, but the server still accepts them afterwards, free. Charging them needs a price and a payment flow: decide whether to block, charge or leave as it is.
- **E59 PR 5, withdrawing while a new version waits:** "Desistir da compra" works on a published site (`live`, `grace`, `offline`, `suspended`). Between "Atualizar meu site" and "Publicar as mudanças" the database refuses it, so the page gives the contact address instead. If the lawyer prefers the button always there, the withdrawal function needs a migration.

Since 2026-10-27 the owner does not approve each task. Choices the plan reserved for the owner are taken with the recommended option and listed here; any of them can be reversed.

- **2026-11-05, sign-in and sign-up:** the two pages are one frame (the same card, with the morning light behind it), and the sign-in link by email was removed: signing in is with the email and password only. An account without a password (made with the old link) signs in through "Esqueci a senha", which sends a link to create one. Optional, in Supabase: Authentication > Emails, the "Magic Link" template is no longer used.
- **E25, 5 steps and client domains:**
  - The word is *passo* everywhere the client reads it. Exceptions kept: *Verificação em duas etapas* (the usual name of two-factor sign-in) and *Perguntas frequentes* (a section of the client's site).
  - Publicar lives at `/meus-sites/<site>/publicar`; the dashboard's button for a finished site is *Publicar*. The site's timeline keeps its named milestones (no numbers).
  - The 5th step sends the answers; a site already sent saves and goes back to its page (*Salvar e voltar ao site*); asking for 3 new directions stays on the site's page.
  - The www pair: the www is connected and the root redirects to it, because pointing a root domain needs Cloudflare's Enterprise "apex proxying". Another subdomain connects as typed.
  - The client's own domain becomes the main address once active (they can switch back); a suspended site keeps its domain mapped and shows the suspension page there.
  - The domain check uses the Public Suffix List as a data file in the repository (MPL 2.0, server only) instead of installing a library.
  - The HTML canonical link of the generated pages changes with the next build, not at once.
  - Database migrations: none for the 5 steps (no table or function names the steps); `20261105000000_site_domains.sql` for the domains.
- **E24, cost control:**
  - Sites that wait on us (generating, building, in review) are never deleted for inactivity, only those that wait on the client.
  - The cleanup runs inside the existing keep-alive cron (one schedule), not in a second cron.
  - The reviewer's model calls are recorded in `ai_calls` but still do not count toward the daily AI budget, as before E24.
  - Opening the payment counts as activity (a payment created or updated renews the deadline).
  - The profile menu's "Criar meu site" still opens `/criar`, which explains why a second site cannot start; only the dashboard button is disabled.
  - The Terms version was not bumped: the text is still a draft waiting for legal review, so nobody is asked to accept again yet.

- **E20, design review:**
  - **Fixed:** without a GPU the hero's light canvas lost its context and Chrome drew its broken-canvas icon in the hero's top left corner (on phones, over the title). The canvas now leaves the layout when it cannot draw, as the vine's already did.
  - **Fixed:** one term for the art directions, *direção* (see E19 below).
  - **Fixed:** in the dashboard a site *No ar* had a grey dot, the same as an idle one; it is now a steady green (pulsing green stays for work in progress, yellow for your turn) and problems (*Precisa de atenção*, *Suspenso*) are red.
  - **Fixed:** the account page had two sections called *Seus dados*; the download one is now *Cópia dos seus dados*.
  - **Fixed:** on a site's page the directions section repeated the status line (*Escolha uma das 3* twice); it is now *As 3 direções*. The three cards keep their *Escolher esta* buttons on one line, whatever each note's length.
  - **Fixed:** a live site's page showed the download before its address; the address comes first.
  - **Fixed:** step 6 said twice that the page can be closed.
  - The hero line no longer leaves a lone word at the end of a line (`text-wrap: pretty`).
  - **Kept on purpose:** the skill used for this review asks for testimonials, numbers and "social proof" in the hero; BrotaSites has no real ones yet and the project rules forbid inventing them, so none were added. It also asks for Framer Motion and new shadcn components; the page already has its own motion (E18) and adding libraries needs the owner's OK, so none were added.
  - **Suggestions left for the owner** (not done, they change the look): a real example of a finished site in the hero once there is a real, authorized client; and on the sign-in and sign-up pages, the header's "Entrar ou cadastre-se" link could be hidden (it points to the page itself).
- **E19, copy review:**
  - Rule used: one idea per block, supporting text of one or two short lines, answers that lead with the yes or no. Details stay in Ajuda and in the legal pages.
  - The H1 and slogan stay (*Sete perguntas e seu site pronto.*). The final call became *Seu site começa com sete perguntas.* and the hero line *Você responde, escolhe o visual e aprova. A gente monta o site. Sem código.*
  - The term stays *as 3 direções* everywhere (E20 reverted a short-lived *3 visuais*, which clashed with the statuses, buttons and form step that say *direção*).
  - The feature *Endereço e mapa* (*sem sair do site*) promised an embedded map, which client sites do not have; it is now *Como chegar* (*Um toque abre a rota até você no mapa.*).
  - Not changed: Termos and Privacidade (their wording waits for the lawyer), the team area, server error messages and status texts (already one line).
- **E18, home page motion and navigation:**
  - **Price glow (item 4):** instead of animating the gradient's angle (a registered `--glow-angle`, which repaints the gradient every frame), the arc is a square with a conic gradient that turns with `rotate` on its own layer inside the masked rim (and the blurred halo): only compositing each frame. The mouse eases it the short way round with requestAnimationFrame; on leave the CSS turn restarts from that angle (a negative `animation-delay`).
  - **Section scroll (item 5):** a small requestAnimationFrame scroller, not CSS `scroll-behavior: smooth` (which fixes neither the duration nor the curve, and would also change the back button and every other anchor). 600 to 900 ms by distance, ease-in-out cubic, stops under the 64px header (the section's `scroll-margin-top`). From another page the target is kept in `sessionStorage`, the home page opens at the top and then scrolls (a direct load of `/#preco` still jumps, as browsers do).
  - **Vine (item 7):** clipped in its WebGL shader by the content's boxes (up to 64 on screen, a 10px soft edge) and the 2D leaves faded by the same rule, rather than drawn behind opaque blocks: the page keeps its transparent text blocks and its look, and nothing new is painted. Boxes are measured when the layout changes (ResizeObserver, fonts), never on a mouse move; scrolling shifts them by `scrollY`. The vine only runs where a GPU draws it (as before), so it could not be checked on screen in this container (no GPU); its rule is covered by unit tests.
  - **Stem direction:** the prompt asked for the stem to be thick and dark at the base and thin and light at the young tip, and for the ink to follow the scroll downward to the bloom at the last question. Read together, the base is at the top (where the ink starts) and the young tip at the bottom (where it blooms); that is how it is drawn.
  - **Phone menu:** signed out, its main button is again "Criar meu site" (the specular one), with the sign-in link in the list (E30: now "Criar conta" and "Entrar"); signed in, the account block without "Criar site", "Sair", then "Criar site" as the main button.
  - **Sign-in page:** "Ainda não tem conta? Cadastre-se" moved up, right under the title, in a light green box.
  - Button profile (hovering the hero button for 3 s, Playwright trace in this container): paint 804 → 67 times (144 → 13 ms), raster 386 → 81 tasks (234 → 21 ms), style recalculation 320 → 105 ms; frames at 16.7 ms before and after, no long tasks either way. The light no longer goes through inherited CSS variables with transitions, which recalculated and repainted the whole button on every frame. One cost went up: compositing (Layerize) about 0.8 ms per frame instead of 0.1, from the page's extra layers (the turning glow, the leaves' animations); no frame is dropped.
  - Lighthouse, home page, this container (phone / desktop, performance / accessibility / best practices / SEO): before 75 / 100 / 100 / 100 and 100 / 100 / 100 / 100 (phone LCP 3.5 s, TBT 620 ms); after, two runs, 94 and 93 / 100 / 100 / 100 and 100 / 100 / 100 / 100 (phone LCP 2.7 s, TBT 150 to 200 ms). The phone score varies between runs here (E17 measured 93 on the same page).
  - **Fixed on the way:** without a GPU the vine's WebGL canvas, once its context was dropped, painted a white sheet. The old margin mask hid it (the margins are light anyway); over the whole page it would have hidden everything under the header on computers whose GPU the browser blocks. The vine now removes its canvases when it cannot draw, and an e2e test checks that the hero title's ink is visible and no canvas is left without a GPU.
  - The 44px touch-target check now waits for the running entrances to end before measuring (entrances come back on every scroll and move elements for a moment); the sizes it checks are unchanged.
  - JavaScript of the home page: 168.8 KB transferred (531.5 KB uncompressed), 3.4 KB more than before (8.7 KB uncompressed).
- **E17, one header and the profile menu:**
  - **Name and team on the public pages** (owner's choice, 2026-10-29): the prerendered public pages only know that someone is signed in, so their profile button shows the person icon and the menu reads the name, the email and "Área da equipe" from `/api/account/me` when it first opens (the four account items show at once). The signed-in pages render the initials and the full menu from the server.
  - The menu is built in the project (no new library): the ARIA menu-button pattern, items of 44px, Escape and Tab close it, a click outside too.
  - Signed out, the home page's header shows "Entrar" but not "Criar meu site" (its hero has the button, as before); every other page shows both. Signed in, "Criar site" shows on every page, next to the profile button.
  - The dashboard's notices bell moved from the old header to the greeting; the team area's links became tabs under the header; the form shows its progress under the header, without a second brand or account menu.
  - Footer: the full one everywhere, a single line on the sign-in, sign-up and password screens.
  - **Fixed on the way**: since E16 the home page logged a React hydration error (#418): the header compared the prerendered internal address ("/visitante") with the visible one ("/") and rendered differently. The header now reads the visible address.
  - Lighthouse of the home page, this container, phone / desktop (performance / accessibility / best practices / SEO): before (main, E16) 62 / 100 / 92 / 100 and 100 / 100 / 92 / 100 (phone LCP 4.2 s, TBT 1,190 ms; the 92 was the hydration error); after 93 / 100 / 100 / 100 and 100 / 100 / 100 / 100 (phone LCP 3.0 s, TBT 150 ms).
- **E16, account dashboard:**
  - **Public pages, two prerendered versions** (owner's choice, 2026-10-29): `/`, `/ajuda`, `/termos` and `/privacidade` are built twice (`/visitante/...` and `/logado/...`, `src/lib/public-variant.ts`); the proxy, which already reads the session, serves the right one under the page's own address and answers 404 to the internal addresses. The pages stay static and the menu never flickers.
  - **`Vary: Cookie`**: Next.js writes its own `Vary` on every rendered page and replaces ours; it is kept on redirects and API answers. The pages that differ per session are still never stored by a shared cache: the dashboard and the account pages send `Cache-Control: private, no-store`, the public pages `private, no-cache`. To verify after the first deploy: that Vercel keeps `private` on the public pages (if it changes it to `public, max-age=0, must-revalidate`, caches still revalidate every time, so no one gets another person's menu).
  - **Data**: the dashboard reads the profile, the sites (with their name, answered steps and the two milestone events embedded), the latest 15 notices and the unread count in four requests sent at once, with the person's session; nothing is read per site. Milestone dates come from what already exists (`created_at`, the first `directions_ready` and `site_built` events, `approved_at`, `published_at`); no new column.
  - **Notices**: made by triggers on `sites.status` (directions ready, ready for approval, published, suspended, suspension lifted), on `admin_decisions` ("request_changes") and on the email confirmation. "Directions ready" is unique per round; the others are made once per real status change. The admin's note never goes into a notice. Retention: read notices older than 90 days are deleted when the person gets a new notice.
  - **Menus**: signed out, the header shows "Entrar" and, where there is no "Criar meu site" button (home page and phone menu), "Criar conta". Signed in: Painel, Criar site, Perfil e segurança, Sair. "Criar site" in the header goes to `/criar` (which opens the latest draft); "Criar outro site" on the dashboard goes to `/criar?novo=1`.
  - **Suspended sites**: the status text is now "Seu site foi suspenso. Veja os motivos na página do site." everywhere (no contact screen).
- **E3, fonts of client sites:** 13 open-license (SIL OFL 1.1) families, licenses checked in the Google Fonts repository: Fraunces, Instrument Serif, DM Serif Display, Cormorant Garamond, Young Serif, Bricolage Grotesque, Space Grotesk, Manrope, DM Sans, Fredoka, Baloo 2, Caveat and Kalam, in 9 pairs (`packages/catalog/src/fonts.ts`). Playfair Display was left out: its name is a Reserved Font Name, and the OFL treats the subset we ship as a modified version. To see them, run `pnpm --filter @brotasites/catalog specimen` and open `packages/catalog/dist/specimen/index.html`.
- **E6, taste calibration (food):** the first variants, `hero-feast`, `sobre-manifesto` and `servicos-menu`, were rendered in the four states (good photo, weak photo, no photo, long text) at 360 and 1280 px and sent to the owner on 2026-10-27; production went on with that taste. To see them again: `node packages/templates/scripts/variant-states.mjs --out /tmp/states --hero hero-feast --sobre sobre-manifesto --servicos servicos-menu`, then open `/tmp/states/index.html`.
- **E8, AI model:** `claude-opus-5-5` (Claude Opus 5.5), set by `AI_MODEL_ID`, with effort `medium`. Prices checked on 2026-10-27 at platform.claude.com/docs/en/about-claude/pricing (USD per million tokens, before taxes):

  | Model | Input | Output | Cache read | Notes |
  |---|---|---|---|---|
  | Claude Opus 5.5 (chosen) | $4 | $20 | $0.20 | Default model of the current line; 1M context, 128K output |
  | Claude Sonnet 5.5 | $2 | $10 | $0.10 | Half the price; the alternative if the cost per site matters more |
  | Claude Haiku 5.5 | $0.10 | $0.50 | $0.01 | Cheapest; a risk for Portuguese copy quality |
  | Claude Fable 5.1 | $10 | $50 | $0.25 | Most capable, not needed for this task |

  Estimate (to verify with the live evaluation, since thinking tokens vary): one round of directions plus copy sends about 7,000 input tokens and gets up to about 6,000 output tokens, so about US$ 0.15 per round on Opus 5.5 (US$ 0.30 with a retry) and about half on Sonnet 5.5. With the default limits (20 rounds per site per day, US$ 20 per day for the whole platform) the worst case is bounded. To switch to Sonnet 5.5, change `AI_MODEL_ID` to `claude-sonnet-5-5`; nothing else changes. The requests also turn on server-side refusal fallbacks (`fallbacks: "default"`, beta `server-side-fallback-2026-07-01`), so a false-positive safety decline is retried on the model Anthropic recommends instead of failing the round.
- **E9, reviewer agent:** same model as the AI layer (`AI_MODEL_ID`). Estimate, to verify with real use: one review round sends two screenshots and the page's text, about 13,000 input tokens and up to 2,000 output tokens, so about US$ 0.09 per round on Opus 5.5; the loop runs at most 3 rounds. The deterministic checks have no cost.
- **E10, job queue: Trigger.dev.** Generation builds sites with Astro and sharp and reviews them in Chromium (Playwright), which takes minutes and a real browser. Inngest runs each step inside our own functions (on Vercel), where Chromium and long builds do not fit; Trigger.dev runs tasks on its own machines, with no maximum run time, and has an official Playwright build extension. Checked on 2026-10-28 in the official pages (trigger.dev/pricing, trigger.dev/docs/limits, trigger.dev/docs/config/extensions/playwright; inngest.com/pricing, inngest.com/docs/usage-limits/inngest), through search results, because this session's network could not open the two sites directly, so **to verify** in the account before relying on them:
  - Trigger.dev Free: US$ 0 per month with US$ 5 of usage included, 20 concurrent runs in production, no maximum run duration; the small machine costs US$ 0.0000338 per second plus US$ 0.000025 per run. At that price the US$ 5 cover roughly 1,200 two-minute runs a month on the small machine; the build with the Chromium review may need a larger machine, which costs more per second (to verify when deploying).
  - Inngest Free: 50,000 executions per month, 5 concurrent steps, no overage (execution pauses at the quota), and the code runs on our side.
- **E10, form and dashboard choices:**
  - Signing in is required before the first question, so the sign-in page no longer offers "Continuar sem entrar"; it links back to the home page instead.
  - After approval the client can change two colors of the approved palette, the main color (buttons) and the accent, in step 2. The build applies them with the engine's overrides and pulls them to the nearest tone that keeps AA; the rest of the identity stays locked. Other palette roles are not offered, to keep the screen simple.
  - The "Como funciona" section shows the 7 steps of the new form with small still pictures; the old pictures of templates and palettes were removed.
  - Sites wait in "in review" for a person (CLAUDE.md: at first every site is reviewed by hand). The admin queue comes in E11; until then `REVIEW_SKIP_HUMAN=true` sends finished sites straight to the client, in development only. (Superseded by E56 PR 3: `REVIEW_POLICY`, `automatic` by default; see "Review policy (E56)" below.)
  - E11, admin panel: decisions go through `server_admin_decide` and are logged in `admin_decisions`, which not even the server can rewrite. Asking for changes or suspending needs a note (the change note goes to the copy step; the suspension reason is shown to the client). Suspending today only changes the status on the platform; taking the site offline in the Worker comes with E12.
  - E11, catalog weights: a recommended variant weighs 3 times more (the cap); a recommended composition is used by Fiel à marca or Evolução 60% of the time when it fits the site, and never by Contraste, so at least a third of the suggestions explore (the docs ask for 20%). Retired compositions and variants are not drawn and the art director's proposals with them are refused; a section never loses its last variant. To change these numbers, edit `packages/engine/src/weights.ts`.
  - E12, hosting: the preview host is `previa.<BASE_DOMAIN>` (the design doc said `ver.`), previews expire 30 days after each build, the .zip export link lasts 10 minutes, and suspended sites answer 503 with a neutral page ("Site indisponível"). Nobody sets `grace` or `offline` yet: renewal (R$ 99/year) is not built (superseded by E54: renewal per plan and the grace routine are built). The `CLAUDE.md` row "Workers KV: to verify" can now point to `docs/hosting.md`, Costs (Claude Code cannot edit `CLAUDE.md`).
  - E13, blind test design: the 20 sites are 10 pairs of the same fictional business (one BrotaSites, one hand-made from the same brief), so the comparison is about the making, not the business. Each answer is a forced choice (A or B); "do not guess above chance" is a one-sided binomial test at 5% over all answers, and "prefer the generated sites in at least half of the pairs" counts a pair when most of its participants preferred the generated site. The businesses are 10 of the 30 of the AI evaluation (4 food, 3 beauty, 3 events), each taking the three directions in turn. Participants are not told which product is tested, only that in each pair one site was made with AI.
  - E13, fixes found by the kit: without a logo, the header link was 40 px tall (under the 44 px target) and its accessible name did not contain its visible text; and a hero title too large for its column broke words in the middle ("Forn" / "o"), since browsers without Portuguese hyphenation break anywhere. Both are fixed in the templates, and the reviewer now flags a word broken in the middle of large text. The pipeline tests had not caught them because they skip the browser checks and the fixture site has a logo.
  - E13, home page decorations: the hero's light rays and the vine that follows the mouse now run only where a GPU draws them; without one (software WebGL) the page shows without them. Lighthouse on the home page went from 58 to 94 on phones. To bring them back everywhere, remove the check in `apps/platform/src/components/site/webgl.ts` (not recommended).
  - E15, accounts (decisions of 2026-10-29, asked to the owner because the plan contradicted Supabase's documentation):
    - **The email is confirmed before the first sign-in.** The plan asked that an unconfirmed account could sign in and save its draft; with "Confirm email" on, Supabase gives no session until the link is used, and turning it off would mean writing our own confirmation. The owner chose Supabase's way. The server and the database still refuse sending the form and paying without a confirmed email (defense in depth), and a banner with "Reenviar e-mail de confirmação" shows if such a session ever exists.
    - **Session cookie readable by the browser (not HttpOnly).** The plan asked for HttpOnly; Supabase documents it as not feasible when the browser uses the session, which the form and "Meus sites" do. The owner chose Supabase's default plus a CSP: host-only, Secure, SameSite=Lax, and a nonce CSP with 'strict-dynamic' on the signed-in pages. Making it HttpOnly later means moving every data access to the server (a step of its own).
  - E15, CAPTCHA: Supabase's own CAPTCHA protection with Turnstile, rather than checking the token in the platform. It protects Supabase's Auth API itself (a bot calling it directly is refused too), which a check in our routes cannot. The cost: the widget is on every sign-in, not only after 3 failures as the plan suggested (in "Managed" mode it rarely asks for a click). Sign-in links, resets and resends carry it too.
  - E15, rate limits: a counter in the database (`server_rate_limit`, fixed windows, hashed keys) rather than a Vercel feature, so it works on any plan and every server instance shares it; Supabase's own limits stay on top.
  - E15, sensitive changes: changing the email, creating a password (accounts made with the old sign-in link, removed on 2026-11-05) and deleting the account need a sign-in from the last 10 minutes; the page says so and links to /entrar. Changing an existing password asks for the current one.
  - E15, deleting an account: the sites, drafts, photos and directions go at once; a published site answers "offline" (410) right away and its files leave R2 with the next `site-purge` run; paid charges stay in `payments` without the site, with who paid (`retained_customer`), for the tax period (how long: with the accountant). Team accounts are not deleted from /conta (their decisions keep their id); the owner removes them.
  - E15, "Criar meu site" without an account leads to /cadastro; the other signed-in pages lead to /entrar. Both link to each other.
  - Payments: one `PaymentProvider` interface with a stub (`apps/platform/src/lib/server/payments.ts`). The amount always comes from `config/pricing.ts`.

## Team panel (E52)

PR 1 (navigation, "Hoje", search) needs nothing from the owner: no account, no variable, no migration.

PR 2 (Sites tabs) needs nothing from the owner either. Its migration (`20261205000000_site_status_since.sql`, one column and one trigger, additive) was applied to the Supabase project by Claude, as the owner allowed. To change when a site counts as stuck, edit `apps/platform/src/config/admin.ts`. The next PRs will list here the read-only tokens they can use (Cloudflare billing, Anthropic Admin, Resend, Trigger.dev, Vercel); each is optional, and without it the panel says "sem dados" instead of a number.

PR 3 (Serviços > Uso: AI, Supabase and Cloudflare usage against their limits, 30-day charts). Its migrations (`20261206000000_service_usage.sql`: the `service_usage_snapshots` table, team-only RLS, and the `server_supabase_usage` function; `20261207000000_service_usage_gaps.sql`: what a collection could not read) were applied to the Supabase project by Claude. AI and Supabase values work with no step from the owner. Two optional steps:

1. **Cloudflare usage (read-only token).** Without it, the Cloudflare rows read "Sem dados: falta o token de leitura da Cloudflare".
   1. Open dash.cloudflare.com and sign in.
   2. Click your profile icon (top right) > **My Profile** > **API Tokens** (left menu).
   3. Click **Create Token**, then at the bottom **Create Custom Token** > **Get started**.
   4. Token name: `brotasites-painel-leitura`.
   5. Permissions: choose **Account** > **Account Analytics** > **Read**. Add nothing else (the token can only read numbers; it cannot change anything).
   6. Account Resources: **Include** > your account.
   7. Click **Continue to summary** > **Create Token**. Copy the token now (it is shown once). Do not paste it in a chat.
   8. Open vercel.com > the `brotasites` platform project > **Settings** > **Environment Variables**.
   9. Key `CLOUDFLARE_ANALYTICS_API_TOKEN`, value the token, environments **Production** (and **Preview** if you want it there), mark it **Sensitive**, **Save**.
   10. Check that `CLOUDFLARE_ACCOUNT_ID` is also set there (Cloudflare dashboard home > right column "Account ID"). If not, add it the same way (it is not a secret).
   11. Redeploy (Deployments > the latest > ⋯ > **Redeploy**). Then open `/admin/servicos` and click **Atualizar agora**.
   - Done by the owner on 2026-12-08 (token `brotasites-painel-leitura`, Account Analytics: Read), redeployed by Claude Code. The query's dataset names were checked the same day: the three queries answer without errors. If after the token the rows still read "Ainda sem coleta" or "Não foi possível ler", tell Claude: it will check the names against the docs.
2. **Second daily schedule in Trigger.dev (optional).** The Vercel cron already collects once a day (inside `/api/cron/keep-alive`). For a second run that covers a missed day:
   1. Open cloud.trigger.dev > the BrotaSites project > **Environment Variables** > **Production**.
   2. Add `PLATFORM_CRON_URL` = `https://brotasites.com.br` and `CRON_SECRET` = the same value as in Vercel (copy it from Vercel > Settings > Environment Variables; do not paste it in a chat).
   3. The next `trigger deploy` publishes the `service-usage` task (daily at 09:41 UTC). Without these two variables it runs and reports "not_configured", harmlessly.
   4. The same two variables also run the `stripe-reconcile` task (E53 PR 4, daily at 09:13 UTC, before the alert email): it compares the last 35 days of Stripe payments with Stripe and puts any difference in Hoje ("Conciliação"). It never changes a payment. Without the variables, or while payments are not Stripe, it reports "not_configured", harmlessly. Unlike the service usage, it has no Vercel cron: these two variables are what turns it on.

Limits and prices of each service, with the date they were checked, live in `apps/platform/src/config/services.ts`; the panel shows "a verificar" where a value was not checked (Supabase egress, Workers KV).

PR 4 (Serviços: Trigger.dev, Resend, Vercel, domains, payments; alerts in Hoje and by email). Its migrations (`20261208000000_admin_alert_emails.sql` and `20261208000001_admin_alert_emails_sent.sql`: which alert was emailed on which day, server only) were applied to the Supabase project by Claude. Everything shows without a step from the owner; the email is optional:

1. **Alert email to the team: done by Claude on 2026-12-04, at the owner's request.** Without it, alerts appear only in the panel's Hoje. With it, the daily routine sends one email listing what is urgent or needs attention, never the same alert twice in a day.
   - Resend: key `brotasites-alertas` created with **Sending access**, restricted to the verified domain `brotasites.com.br`. The key went straight into Vercel; it was never shown in the chat nor written to the repository.
   - Vercel, project `brotasites`, **Production**: `RESEND_API_KEY` (Sensitive), `ALERT_EMAIL_FROM` = `BrotaSites <alertas@brotasites.com.br>`, `ALERT_EMAIL_TO` (Sensitive) = the owner's account email. To add or change recipients: vercel.com > `brotasites` > **Settings** > **Environment Variables** > `ALERT_EMAIL_TO` > **Edit** (several addresses separated by commas) > **Save**, then redeploy.
   - The variables take effect with the next production deploy (the merge of PR 4). The next daily run (11:17 UTC) then sends the email if there is anything urgent or needing attention.
   - To revoke: resend.com > **API Keys** > `brotasites-alertas` > **Delete**; then remove `RESEND_API_KEY` in Vercel.
   - Resend's Free plan allows 100 emails per day and 3,000 per month (read from your Resend account on 2026-12-04); the alerts use at most a couple a day.
2. **To verify (Claude could not read these sites from its session on 2026-12-04):** the Trigger.dev Free plan's limits (trigger.dev/pricing) and the Vercel Hobby limits (vercel.com/docs/limits). Until then the panel says "Limites a verificar" for both. There is no automatic reader for Vercel usage or for the account emails Resend sends for Supabase; their rows say so instead of showing a number.

PR 5 (Receita e lucro, Qualidade, Tendências do funil). No migration and no new variable. One thing to decide or confirm:

1. **The dollar rate (to verify).** Costs are billed in dollars; the panel shows reais at R$ 5,50 per dollar, marked "a verificar". To change it: edit `usdToBrl` in `apps/platform/src/config/limits.ts` (`rate`, `checkedOn` with the date you checked, `toVerify: false`) or ask Claude to do it with the rate you want.
2. Revenue stays "Sem dados ainda" until Stripe runs live (`PAYMENTS_MODE=stripe` with a live key and `STRIPE_LIVE=on`, E53 PR 4); test payments never count.

PR 6 (Sistema: Saúde, registro da equipe, pausa da geração, planilhas). One migration (`20261209000000_admin_system.sql`, applied by Claude once the PR's CI is green), no new variable. Nothing for you to do; how to use it:

1. **Pause generation** (Painel > Sistema > Saúde > "Pausa da geração"): write the reason, click "Pausar a geração", then "Confirmar". New rounds of directions are refused with a notice (the client does not lose a round), and the jobs that spend AI wait in the queue. Publishing paid sites keeps running. "Retomar a geração" starts the jobs that waited. While paused, "Hoje" may list those jobs as stopped: that is expected.
2. **Registro da equipe:** every team action (approve, ask for changes, retry, release, takedown, refund, catalog, limits, domain orders, "Atualizar agora", pause, downloads) is written with who and when, never notes or e-mails. Nobody can edit or delete it, not even the server.
3. **Planilhas:** "Baixar registro (CSV)" and "Baixar lista de sites (CSV)" open in Excel (`;`, UTF-8). The sites list has the business name, address, status and dates; no e-mail.

## Company e-mail addresses (2026-12-04)

The platform's domain `brotasites.com.br` has its DNS on Cloudflare since 2026-12-04, active at 15:35 UTC (the owner changed the nameservers at Registro.br to `margot.ns.cloudflare.com` and `troy.ns.cloudflare.com`). The records copied there: the platform, `admin.` and `www.` (Vercel, DNS only, not proxied) and Resend's `resend._domainkey`, `send` and `rsend`.

The addresses are forwards, not mailboxes: Cloudflare Email Routing receives the message and the Worker `brotasites-email-equipe` forwards it to both partners' own inboxes (the list is the Worker's `FORWARD_TO` variable, in the Cloudflare dashboard; each address on it must be verified under Email Routing > Destination addresses). To answer *as* one of these addresses from Gmail, use "Send mail as" with Resend's SMTP (it shares Resend's daily limit with the alert e-mails):

1. Resend > API Keys > Create API Key: name `gmail-<your name>`, permission "Sending access", domain `brotasites.com.br`. Copy the key (it is shown once) and keep it out of chats and the repository.
2. Gmail > gear > See all settings > Accounts and Import > "Send mail as" > "Add another email address". Name `BrotaSites`, address `admin@brotasites.com.br` (or `contato@`).
3. SMTP server `smtp.resend.com`, port `465` (SSL), username `resend`, password: the key from step 1.
4. Gmail sends a code to that address; it arrives in your inbox through the forward. Type it to confirm.
5. When writing, pick the BrotaSites address in "From".

| Address | What it is for | Where people see it |
|---|---|---|
| `contato@brotasites.com.br` | The clients' channel, and the one that gets the most mail. A withdrawal (7 days) can arrive here, so answer quickly. | The footer of every platform page, the Ajuda page, the site's page in Meus sites ("Dúvidas sobre o pagamento? Escreva para…" and the notices about the site), and the Terms (the service's contact and one of the ways to withdraw). |
| `privacidade@brotasites.com.br` | Requests about personal data (LGPD): see, correct or delete someone's data. Kept apart so legal deadlines are not missed. | The Privacy page. |
| `abuso@brotasites.com.br` | Reports of a client site that breaks the rules (scam, illegal content, someone else's brand). The team checks and, if needed, takes the site down from the team panel. | The Terms ("Viu um site feito no BrotaSites que descumpre estas regras? Denuncie…"). |
| `admin@brotasites.com.br` | The company's own use: sign-ups at services, invoices, bank, suppliers, so accounts belong to the company and not to one partner's personal address. Not shown anywhere on the platform. Not a team account in the panel: each partner has his own admin account (owner's decision of 2026-12-04), so the team log shows who did what. | Nowhere. |
| `alertas@brotasites.com.br` | Send only: the sender of the team panel's alert e-mails (`ALERT_EMAIL_FROM`). Nobody reads it, so it has no forward. | The team's alert e-mails. |

Tip: in Gmail, add one filter per address (for example `to:abuso@brotasites.com.br`) with its own label, so each subject stays apart.

Moving services to `admin@` (wait until a test message to it reaches both partners):

- Keep Registro.br and Cloudflare on a personal address. `admin@` only works while the domain (Registro.br) and Cloudflare are up; if either fails, a password reset sent to `admin@` would never arrive and nobody could get in to fix it.
- The rest can move: Vercel, Supabase, Resend, Trigger.dev, Anthropic, GitHub, and later Stripe and the accountant. Where possible, add `admin@` (a second e-mail on the account, or an invited team member) instead of replacing the personal one, and keep a personal recovery address.
- Both partners receive every password reset sent to `admin@`, so turn on two-step verification with each person's phone on every service that has it.

## Review policy (E56 PR 3, 2026-12-10)

- **What changed:** `REVIEW_POLICY` replaces `REVIEW_SKIP_HUMAN`. The default, `automatic`, shows every finished site to the client with no person before it; `hybrid` keeps high-risk categories (mandatory review: regulated health) with a person; `human` keeps every site with a person. Set it in Trigger.dev > Production > Environment Variables; an unknown value stops the jobs at start. Remove `REVIEW_SKIP_HUMAN` there when convenient: it is ignored and only logs a warning.
- **Still pending, and the automation does not replace it:** the legal validation of the advertising rules of regulated health (CFM, CRO, CREFITO, CRP, CFN and the other councils) and of law (OAB). The gates apply the rules as written in `docs/categories.md`; a lawyer must confirm them. Until then, `hybrid` is the cautious choice for those categories.
- **Stays:** the team's button to take a site offline (E42) and the suspension. The optional sampling list ("Fila de revisão" > "Amostragem") shows sites released with a low reviewer score; looking at it never holds a site.
- **Incidents:** when the cascade cannot finish a site, it shows in "Hoje", goes into the daily alert email, and the client reads "Estamos finalizando o seu site".


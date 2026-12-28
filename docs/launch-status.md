# Launch status (E34, E35, E39)

What production needs, what the owner reported as done, and the order of what is left. The variable tables are generated from `scripts/launch/requirements.mjs`, the same list `pnpm check:launch` uses; a test (`scripts/launch/requirements.test.mjs`) fails when the code reads a variable that list does not have, or when the deploy workflows use a GitHub secret or variable it does not list. If a table here and that file disagree, the file wins.

No value here is a secret. Secrets go only in Vercel, Trigger.dev, GitHub's `production` environment or the Cloudflare dashboard, never in the repository. The Cloudflare account id and the KV namespace id in `apps/sites-worker/wrangler.jsonc` are identifiers, not secrets.

## How to check

- `pnpm check:launch --target vercel --env <file>`: compares a file from `vercel env pull --environment=production <file>` with what the platform needs. Prints only names and states (presente, faltando, vazia, exemplo, valor errado, conferir), never values. Delete the file afterwards.
- `pnpm check:launch --target trigger --env <file>`: the same for the jobs.
- `pnpm check:launch --target worker`: reads `apps/sites-worker/wrangler.jsonc` (domains, account id, KV id, and `workers_dev`, which must be `false`; the zeros are refused). `EXPORT_SECRET` shows as "conferir": it lives in the Cloudflare dashboard, where no script reads it.
- `pnpm check:launch --target github`: lists the secrets and the variable GitHub needs for the deploy workflows, and where they go. It reads nothing (GitHub never shows a secret back).
- `pnpm --filter @brotasites/jobs image:smoke`: builds a folder laid out like the Trigger.dev image (only the packages and files `apps/jobs/trigger.config.ts` puts there) and generates the example site from it (E35d). Needs the npm registry; no account.
- `pnpm check:launch --online`: fetches the platform, the admin host and the sites domain and says what answers.
- The team panel opens on "Hoje" (`/admin`, E52): everything waiting on the team (failed sites, withdrawals, domain alerts, stuck jobs, the AI budget, failed deletions and payments, reviews), with a line when a source could not be read. Ctrl/Cmd+K searches sites, accounts and domains. The review queue moved to `/admin/revisao`.
- The panel's frame and "Todos" (2026-12-28): `/admin` takes the whole screen, in a route group of its own (`app/(panel)`) without the site's header, footer or effects; the menu stays while the content scrolls, with "Voltar ao site" and "Sair" at its foot (in "Mais" on a phone). Sites opens on "Todos" (`/admin/sites`): every site, drafts included, with the count of each status as its filter and a search by name, e-mail or address (sent in the body, never in an address). A list that cannot be read is an error, never an empty list. Cause of the list that showed nothing since 2026-12-03: it read `sites.plan`, a column that never existed (the plan is on the payment); `lib/server/select-columns.test.ts` now checks every column the platform reads against the migrations, and found the same mistake in the global search by domain.
- Sites (E52 PR 2): "No ar" (`/admin/sites/no-ar`: plan, client, own domain, version, last deploy, with the old filters and search), "Em produção" (`/admin/sites/producao`: stage, time in stage, AI cost, rounds, last failure) and "Precisam de atenção" (`/admin/sites/atencao`: failures and stages past their limit, with "Tentar de novo" after a confirmation and "Contatar cliente"). Stuck limits in `apps/platform/src/config/admin.ts` (building 20 min, review 24 h, choice 3 days; red at twice). Migration `20261205000000_site_status_since.sql` records when the status changed; older sites show the time as "estimado".
- Serviços > Uso (E52 PR 3, `/admin/servicos`): AI (today against the daily budget, month), Supabase (database, files, people who signed in this month as an estimate of MAU) and Cloudflare (site requests per day, R2 storage and Class A/B operations, custom domains) against their plan limits, with an 80 % warning, the cost past the free tier in R$ and US$, and a 30-day chart with its table. Collected daily by the Vercel cron (keep-alive) and optionally by the Trigger.dev `service-usage` schedule; "Atualizar agora" at most every 5 minutes. Migrations `20261206000000_service_usage.sql` and `20261207000000_service_usage_gaps.sql` applied. A value too old for its period, or followed by a failed read, shows its date and no level; Supabase shows no overage cost while on Free. Cloudflare needs the read-only token `CLOUDFLARE_ANALYTICS_API_TOKEN` (owner step); its GraphQL dataset names were checked on 2026-12-08 (the panel's three queries ran against the account and answered without errors: Worker requests, R2 storage and R2 operations); the KV limits are still "a verificar". The token was added to Vercel on 2026-12-08.
- Serviços, rest, and alerts (E52 PR 4): Trigger.dev (jobs and failures per day, from the platform's own `jobs` table; plan limits "a verificar"), Resend (the team's alert emails per day; the account's 100/day and 3,000/month read from the owner's Resend account on 2026-12-04; the account emails sent through Supabase's SMTP have no reader yet), Vercel (no reader, Hobby limits "a verificar"), managed domains (on the air, the month's registrations in US$, open alerts) and payments (Stripe since E53 PR 4: "Sem dados ainda" until Stripe runs live, `PAYMENTS_MODE=stripe` with a live key and `STRIPE_LIVE=on`; test and stub payments never show). A service at 80 % of a limit or more shows in Hoje ("Serviço"). The daily crons email the team once per alert per day (urgent and attention items of Hoje) when `RESEND_API_KEY`, `ALERT_EMAIL_TO` and `ALERT_EMAIL_FROM` are set (set in Vercel Production by Claude on 2026-12-04, key `brotasites-alertas`, sending only); migrations `20261208000000_admin_alert_emails.sql` and `20261208000001_admin_alert_emails_sent.sql` applied.
- Revenue, quality and funnel trends (E52 PR 5): "Receita e lucro" (`/admin/receita`: gross, refunds, net revenue, costs, profit and margin per published site), "Qualidade" (`/admin/qualidade`: review time, generation failures, change requests, approvals, AI cost) and "Tendências" of the funnel (`/admin/funil`: sites started, built and published), each by day (30), week (12) or month (12), in São Paulo time. Revenue counts only live Stripe payments (E53 PR 4): with stub or test payments it reads "Sem dados ainda" and profit is not computed, while costs show (AI from `ai_spend`, other services from the PR 3–4 snapshots). Reais are an estimate at the rate in `config/limits.ts` (R$ 5,50, "a verificar"). No migration; no new variable.
- System (E52 PR 6): "Sistema > Saúde" (`/admin/sistema`) lists each part's state in words (database, generation set-up, the pause, stuck jobs, the daily service collection, alert e-mails, payments mode, the second factor), with "Não deu para ler" for a source that failed. The generation pause lives on `team_settings` and `claim_job` holds the AI jobs (`directions`, `build`, `generate`) while it is on; publishing keeps running; resuming starts the jobs that waited. `admin_audit` (append-only, even for `service_role`) is written by every team action. CSV downloads of the log and of the sites list (`;`, UTF-8 with BOM, formulas neutralised). Migration `20261209000000_admin_system.sql`; no new variable.
- AI quality (E56 PR 8): "Qualidade › IA e gosto" (`/admin/qualidade/ia`, 7, 30 or 90 days) shows the visual critic's scores and criteria, review incidents by check (named since E57 PR 6, with the counts of "Cor da marca alterada" and "Logo com contraste ruim", and since E58 PR 5 of the hero and footer checks of E58), the variety of the directions shown, the learned catalog weights and the evaluator's runs; "Custos" compares the month's average per site with the target (US$ 0.70 to 0.90); the site's admin page shows the critic's notes. No migration; no new variable. The variables of E56 for the jobs (per-site ceiling and a model per task) are in the trigger table below.
- The team panel (`/admin/visao-geral`, "Funil" in the menu) says whether site creation is open and, when it is not, which Vercel variables are missing (names only). It also counts generations stuck in the queue for more than 15 minutes.
- Exit code 1 means something blocking is missing; the last line says the next action.

## Services (state reported by the owner on 2026-11-12, not verified)

| Service | Used for | State (informado pelo dono) | What is left |
|---|---|---|---|
| Registro.br | `brotasites.com.br` and its DNS | Done | — |
| Vercel | The platform (`apps/platform`) | `brotasites.com.br` and the `admin` host working; Production variables checked | `TRIGGER_SECRET_KEY` and one redeploy (step 5), on purpose last |
| Supabase | Database, accounts, storage | Migrations applied up to `20261111000000_team_second_factor_switch`; 1 admin; second factor off (E33); CAPTCHA on | `20261105000000_site_domains` (only with E25); turn the second factor back on before selling |
| Resend | SMTP for the account emails | Done; sign-up tested | — |
| Cloudflare zone `brotasites.com` | The sites' domain | Registered, zone active | Proxied DNS records (step 3) |
| Cloudflare R2 | Previews and published sites | Bucket `brotasites-sites` and its token | — |
| Cloudflare Workers KV | Site pointers and status | Namespace `brotasites-hosting` (id in `wrangler.jsonc`) | — |
| Cloudflare Worker (`apps/sites-worker`) | Serves `*.brotasites.com` | Not published | `EXPORT_SECRET` (step 2), then "Deploy Worker" (step 4) |
| Anthropic | The AI (art director, copy, reviewer) | Key in Trigger.dev | — |
| Trigger.dev | The job queue | Production variables set; tasks not published: **deploy blocked** (see below) | Unblock the account, then "Deploy jobs" (step 4) |
| GitHub | Publishing the Worker and the jobs (E35) | Workflows in the repository; secrets not set | Step 1 |
| Turnstile | CAPTCHA on sign-in and sign-up | On in Supabase; Vercel has the site key and no `NEXT_PUBLIC_CAPTCHA_MODE` (checked 2026-12-04) | Nothing |
| Stripe | Payments (card and Pix, hosted Checkout) | Code done (E53); test keys, webhook and live activation are the owner's steps | Test mode before launch; live before charging |
| Cloudflare for SaaS | Domains clients connected before E59 (E25) | On since 2026-12-02 | Nothing; `docs/hosting.md` says when it can go |

### Todas as categorias abertas (2026-11-12)

Since E38 the three launch waves are open (owner's decision). The legal validation of the advertising rules of the wave 3 professions (health councils, OAB) is still pending. The rules of those categories stay on (`docs/categories.md`, "Launch waves"), nobody approves a site by hand (E64), and the automatic gates check every site.

### Build: `__name is not defined` (2026-11-12, E39)

The directions of the first real site worked; its build failed twice with `ReferenceError: __name is not defined` and the site went to `needs_attention`.

- **Cause.** Trigger.dev bundles the jobs with esbuild and `keepNames`, which wraps named functions in `__name(fn, "name")` calls. The reviewer's browser checks hand functions to Playwright (`page.evaluate`), which serializes them and runs them in Chromium. The `__name` helper exists only in the bundle, not in the page, so the first wrapped function failed there. Nothing in the reviewer's checks was wrong; only how the functions reach the browser.
- **Fix.** Every browser context the reviewer and the direction screenshots open registers `KEEP_NAMES_SHIM` (`packages/reviewer/src/browser-checks.ts`) with `context.addInitScript`, before any page code runs. It is a string on purpose: a function would be bundled and wrapped too. It defines `__name` in the page as a function that returns its argument. The checks and quality limits did not change.
- **Test.** `packages/reviewer/test/e2e/keep-names.test.ts` bundles `browser-checks.ts` with esbuild 0.23.1 (the version Trigger.dev's CLI uses) and `keepNames`, and runs it on a local page in Chromium: without the shim it fails with `__name is not defined`, as in production; with it every check runs.
- **Reprocessing a site in `needs_attention`, without creating a new site:**
  - **Team (admin):** the site's page in `/admin` shows "Tentar de novo" at the top. It runs the failed step ("Criar as 3 direções", "Montar o site" or "Publicar") again as a new job with the same answers; the failed job stays, with its error. It asks for a confirmation, works only when nothing is queued or running, and allows `adminRetriesPerDay` (3, in `apps/platform/src/config/limits.ts`) per site in 24 hours. The client sees "Nossa equipe pediu uma nova tentativa." in the site's history.
  - **Client:** a site whose look was already chosen shows "Não conseguimos terminar o seu site" and "Tentar de novo" (`request_rebuild`, limited by the database to 30 per site a day). A site whose directions failed keeps "Revisar as respostas e tentar de novo". The client only ever sees "Algo deu errado do nosso lado. Nossa equipe já foi avisada.": never the technical error.
- **What went wrong, for the team (part 4).** The admin site page opens with "O que deu errado" when a step failed: the step in plain words, its times and attempts, the known cause and what to do (or "Erro não reconhecido"), the masked technical text folded under "Detalhes técnicos" with a copy button, and a link to the run in Trigger.dev. The queue (`/admin/revisao` since E52; "Hoje" at `/admin` lists the same sites) and the overview (`/admin/visao-geral`) show one short line per site; the history adds the team's note to the client's generic "job_failed" entry.
  - **Masking.** `maskJobError` (`packages/schema/src/job-error.ts`) runs in the jobs before an error is logged or stored and again in the admin API before it is returned: the values of the environment's secret variables, `sk-`, `tr_`, `sb_secret_`, JWTs (`eyJ…`), `Bearer …`, `apikey=`/`x-api-key:`/`password=`, credentials in URLs and long base64 runs become `[oculto]`; blank lines are collapsed; at most 2000 characters (the start and the end). The causes table (`JOB_ERROR_CAUSES`) covers variables missing in Trigger.dev (E46: the build stops at once and names them), `__name`, memory, a stopped process, Anthropic credit and key, Supabase, Cloudflare R2/KV, the Astro build and the network.
  - **Run id.** The task saves `ctx.run.id` in the job's `payload.triggerRunId` (no migration). The link uses `https://cloud.trigger.dev/runs/<id>`, which should open the run (to verify on the first failure). Jobs from before this change have no id: search Runs by time.
  - **To decide later:** clients can read their own `jobs` rows (RLS), the `error` column included. It is masked now, and the screens never show it, but a migration with column grants would close it.
- **Passo a passo para o dono, depois de mesclar:**
  1. Espere o deploy da Vercel terminar (ele leva o botão novo do admin).
  2. Confirme em GitHub > Actions > "Deploy jobs" que a publicação terminou verde. Desde o E40 ela roda sozinha depois do merge; se falhar, rode à mão (Run workflow, branch `main`, digite `publicar`). Sem ela, a correção do `__name` não chega ao Trigger.dev e a nova tentativa falha igual.
  3. Abra o site travado em "Hoje" (`/admin`, linha "Falha na geração") ou em Sites > Revisão (`/admin/revisao`, aba "Precisa de atenção") > "Tentar de novo" > confirme. Ou, na conta do cliente, a página do site > "Tentar de novo".
  4. Acompanhe a tarefa em Trigger.dev > Runs. Se falhar de novo, o site volta para "Precisa de atenção"; veja o erro antes de tentar outra vez (o limite é de 3 tentativas por dia).

### Primeira execução real: falta de memória (2026-11-12)

The first real `site-job` (directions) ran on Trigger.dev's default machine (`small-1x`, 0.5 GB) and was killed at 56 s with `TASK_PROCESS_OOM_KILLED`. The job stayed `running` and the site `generating_directions`, with no directions saved.

Since E37:
- `site-job` runs on `medium-2x` (4 GB), with one retry on `large-1x` for out-of-memory only.
- A job left `running` for more than 45 minutes is offered "Tentar de novo" and counted on the team's overview.
- After the merge: run "Deploy jobs", then open the stuck site's page and use "Tentar de novo" once its job is 45 minutes old (or create a new test site).

### Deploy dos jobs bloqueado pelo Trigger.dev (2026-11-12)

Resolved on 2026-11-12, on the owner's side: the jobs were deployed and the first real run started (see above). Kept for the record.

Status: deploy dos jobs bloqueado pelo Trigger.dev: `Deployments are not available for this organization`. "Deploy jobs" builds and uploads the code, then Trigger.dev refuses `initializeDeployment` (`POST /api/v1/deployments`) with that message.

- **Main hypothesis (not confirmed):** a restriction of the Trigger.dev account or organization (plan, billing or a block on deployments). Only the owner can check it, in the dashboard or with Trigger.dev support.
- **Hypotheses the repository can rule out:**
  1. `TRIGGER_PROJECT_REF` belongs to another organization than the token.
  2. `TRIGGER_ACCESS_TOKEN` belongs to another account.
  3. An outdated CLI: since E36 the project uses 4.8.5, the latest at the time.
- **Already in the failed run's log:** with an environment API key the CLI resolves the project (`GET /api/v1/projects/<ref>/prod`) before it builds. That call worked, since the error came only at the deployment. So the key opens that project, which makes hypotheses 1 and 2 unlikely.
- **Since E36,** the workflow's "Diagnóstico (sem segredos)" step prints the CLI version, `TRIGGER_PROJECT_REF`, the kind of key (prefix only), `whoami` (without e-mail) and the project name and id that this key opens. `whoami` reads only a personal login (`trigger login`), never `TRIGGER_ACCESS_TOKEN`, so with the environment key it reports a failure by design; the organization is checked in the dashboard instead.
- **`[bundleSkills] skill discovery failed … Failed to import some task files`:** harmless. Before deploying, the CLI imports the bundled tasks from `apps/jobs` to look for `skills.define(...)`. The project defines no skills, and the tasks' external packages (`sharp`, `playwright`) are not linked in `apps/jobs/node_modules` by pnpm. In the image they are installed, and the real indexer runs there.

### Textos melhores (E41, parte A)

- **Editor de IA.** With `AI_MODE=live`, every text the writer produces gets a second pass (`editCopy` inside `writeCopy`, prompt `editor-2026-11-13.1`): it cuts clichés, varies the rhythm, makes the hero specific and keeps one voice, without adding any fact. Its answer goes through the same checks as the writer's (facts, banned phrases, the hero's concrete fact, the schema) plus a length check (at most 10% longer); if anything fails, or the model errs, the writer's text stays. The report records `copyEditor` (applied, discarded, failed, off). Its cost is counted under "copy" in `/admin/custos` (the `ai_calls` table has no separate task; a migration could split it later) and inside the daily budget.
- **`AI_COPY_EDITOR`** (Trigger.dev, optional): on by default; `false` turns it off. Ignored in simulated mode.
- **O que o dono roda** (passo do dono, gasta créditos): `AI_MODE=live AI_MODEL_ID=… ANTHROPIC_API_KEY=… pnpm --filter @brotasites/ai eval` prints, for the 30 businesses, `editorApplied`, `editorDiscarded`, `editorFailed`, `editorInventedFacts` and `editorBannedPhrases` (both must be 0 in the final sites; the ones caught are counted here), the mean of changed fields and the length ratio. In CI (simulated) the editor is off.

### Visual problems still open at the end of E58 (2026-12-17)

The end-of-E58 contact sheets (`docs/ai-evals/baseline-2026-12-17/critique.md`) show the name hero, straight photos and the immersive hero. Still open, none blocking launch: with a very long name (the form allows 80 characters) the name hero draws it near body size, since it shows the exact name in at most 2 lines, and the brand text in the phone header wraps to four or more lines (left from E57); and the hero photo's entrance animation delays its paint by about 0.5 s (LCP 1.29 s on a throttled phone, the same as E57). Before and after in numbers: `docs/ai-evals/e58-comparison-2026-12-17.md` (E57: `e57-comparison-2026-12-13.md`).

## Order of the remaining steps

Em português, na ordem em que destravam a geração. Nada disso precisa de máquina com o projeto instalado: tudo é feito nos painéis e no GitHub.

1. **Segredos no GitHub.** Em Settings > Environments, criar o ambiente `production` (opcional, mas recomendado: em "Required reviewers", colocar você mesmo, para cada publicação pedir sua aprovação). Nele, em Secrets: `CLOUDFLARE_API_TOKEN` (no Cloudflare, My Profile > API Tokens > Create Token > modelo "Edit Cloudflare Workers", com Account Resources só a sua conta e Zone Resources só `brotasites.com`), `CLOUDFLARE_ACCOUNT_ID` e `TRIGGER_ACCESS_TOKEN` (no Trigger.dev, o projeto > API keys > ambiente Production > preset "Deploy only"). Em Variables: `TRIGGER_PROJECT_REF` (o `proj_…` do projeto). `pnpm check:launch --target github` mostra a mesma lista.
2. **DNS da zona `brotasites.com`.** Dois registros **proxied** (nuvem laranja): `A` com nome `*` e `A` com nome `brotasites.com` (a raiz), ambos com o endereço `192.0.2.1`. É um endereço reservado para documentação: o Cloudflare responde antes de chegar a ele, e é o que a própria documentação do Cloudflare indica para registros que só existem para ligar o proxy (um `AAAA` para `100::` também serve). Sem esses registros, as rotas do Worker existem mas nenhum navegador chega a elas.
3. **Publicar.** Desde o E40, o "Deploy Worker" e o "Deploy jobs" rodam sozinhos depois de cada merge na `main` com o CI verde, cada um quando o merge mexe no que ele publica. À mão: Actions > o workflow > Run workflow (branch `main`, digite `publicar`). Não há passo de subdomínio `workers.dev`: o Worker tem `workers_dev` e `preview_urls` desligados e responde só pelas rotas de `brotasites.com` (E35c). O subdomínio `workers.dev` da conta, usado por outros Workers, não é tocado.
4. **`EXPORT_SECRET` no Worker, uma vez só.** Ele não passa pelo GitHub, e o painel só aceita o segredo depois que o Worker existe (passo 3). No Cloudflare: Workers & Pages > `brotasites-sites` > Settings > Variables and Secrets > Add, tipo Secret, nome `EXPORT_SECRET`, o mesmo valor da Vercel (se ainda não existir na Vercel, gere um valor longo e aleatório e use o mesmo nos dois lugares). Publicações seguintes pelo GitHub mantêm o segredo. Confira com `pnpm check:launch --online`, ou abrindo `https://previa.brotasites.com/` (deve responder o 404 do Worker) e `https://brotasites.com/` (deve levar à plataforma).
5. **Vercel, por último.** Colocar `TRIGGER_SECRET_KEY` (a chave secreta de produção do projeto no Trigger.dev, `tr_prod_…`, tipo Sensitive) e conferir que as variáveis de geração estão lá (`CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_KV_NAMESPACE_ID`, `CLOUDFLARE_KV_API_TOKEN`, `NEXT_PUBLIC_PREVIEW_ORIGIN`, `EXPORT_SECRET`). Fazer **um** Redeploy. A criação de sites abre.
6. **Primeira geração simulada, depois real.** Com `AI_MODE=simulated` no Trigger.dev, criar um site de teste e ver as 3 direções e o site pronto (sem gastar com a IA). Depois trocar para `AI_MODE=live` no Trigger.dev (as variáveis do Trigger.dev entram em cada execução nova; se as tarefas continuarem simuladas, rode "Deploy jobs" de novo) e criar outro. `/admin/visao-geral` não deve mostrar aviso de geração fechada nem gerações paradas.
7. **Antes de clientes reais.** Turnstile conferido em 2026-12-04 (nada a fazer); religar a verificação em duas etapas da equipe (`update public.team_settings set require_second_factor = true;`); revisão jurídica.
8. **Antes de cobrar.** Stripe: chaves de teste e webhook na Vercel, cartão e Pix no painel da Stripe, depois a ativação da conta real, as chaves reais com `STRIPE_LIVE=on`, um pagamento real pequeno com reembolso, nota fiscal com o contador e o prazo de repasse (`docs/owner-steps.md`, "Payments with Stripe", passos (a) a (h)). Até lá, `PAYMENTS_MODE` vazio em produção; `stub` só fora de produção.
9. **Tirar do ar, excluir e desistir da compra (E42, E43).** A migração `20261113000000_takedown.sql` foi aplicada em produção em 14/11/2026 pelo Claude, a pedido do dono. A `20261114000000_withdrawal.sql` (direito de arrependimento) é aplicada depois do merge do E43, do mesmo jeito. Nenhuma variável nova. Regras, decisões e o que ainda falta para a lei (registros de acesso por 6 meses, identificação de quem vende): `docs/legal-compliance.md`.
10. **Domínio dos planos Completo e Premium (E59).** Ligar o registro: `docs/owner-steps.md`, "Managed domains", passo 10. Só depois disso o PR 6 do E59 entra.

## Como reverter

- **Parar de publicar pelo GitHub:** Actions > "Deploy Worker" (ou "Deploy jobs") > botão "…" > Disable workflow. Nada mais roda, nem o automático depois do merge (E40) nem o manual.
- **Voltar uma versão das tarefas:** no Trigger.dev, o projeto > Deployments > a versão anterior > "Promote" (nome do botão a verificar no painel); ou reverta o commit na `main` e o deploy automático publica a versão revertida.
- **Revogar o acesso:** no Cloudflare, My Profile > API Tokens > o token do GitHub > Delete (ou Roll, para trocar). No Trigger.dev, o projeto > API keys > a chave "Deploy only" > Revoke. Depois apague os segredos no GitHub (Settings > Environments > production). Revogar não tira do ar o que já foi publicado.
- **Voltar o Worker a uma versão anterior:** no Cloudflare, Workers & Pages > `brotasites-sites` > Deployments > a versão anterior > Rollback. Os sites dos clientes não mudam: os arquivos e os ponteiros ficam no R2 e no KV.
- **Tirar o Worker do ar:** apagar os dois registros DNS do passo 3 (as rotas param de receber visitas) ou, no Worker, Settings > Domains & Routes > remover as rotas.
- **Voltar as tarefas:** no Trigger.dev, o projeto > Deployments > a versão anterior > Promote. Para parar a geração na hora, tire `TRIGGER_SECRET_KEY` da Vercel e faça um Redeploy: a plataforma volta a mostrar "Estamos preparando a criação de sites" e nada fica preso.

## Variables

"Need": `required` the target does not work without it; `generation` creating sites needs it (the platform keeps creation closed without the Vercel ones, E34); `launch` needed before real clients, not before testing; `optional` a default applies.

### vercel

| Variable | Read by | Where to set it | Need | Without it | Production value |
|---|---|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | platform (`apps/platform`) | Vercel, Production | required | No sign-in, no account pages. | https://<project>.supabase.co |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | platform (`apps/platform`) | Vercel, Production | required | No sign-in, no account pages. | sb_publishable_… |
| `SUPABASE_SECRET_KEY` | platform (`apps/platform`) | Vercel, Production, Sensitive | required | Account creation, sites, the team's panel and the cron fail (503). | secret (never in the repo) |
| `NEXT_PUBLIC_PLATFORM_URL` | platform (`apps/platform`) | Vercel, Production | required | The production build stops (E28). | https://brotasites.com.br |
| `NEXT_PUBLIC_BASE_DOMAIN` | platform (`apps/platform`) | Vercel, Production | required | The production build stops (E28); creating sites stays closed (E34). | brotasites.com |
| `NEXT_PUBLIC_ADMIN_HOST` | platform (`apps/platform`) | Vercel, Production | optional | /admin stays on the platform's address. | admin.brotasites.com.br |
| `CRON_SECRET` | platform (`apps/platform`) | Vercel, Production, Sensitive | required | The daily keep-alive is refused, and Supabase Free may pause. | secret (never in the repo) |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | platform (`apps/platform`) | Vercel, Production | launch | With NEXT_PUBLIC_CAPTCHA_MODE=off: no bot protection; without both, sign-in and sign-up are refused in production. | 0x… (Turnstile site key) |
| `NEXT_PUBLIC_CAPTCHA_MODE` | platform (`apps/platform`) | Vercel, Production | optional | With no Turnstile key either: sign-in and sign-up refused in production. Never "simulated" there. | off (only until Turnstile), then empty |
| `TRIGGER_SECRET_KEY` | platform (`apps/platform`) | Vercel, Production, Sensitive | generation | No job ever starts: creating sites stays closed (E34). | secret (never in the repo) |
| `CLOUDFLARE_ACCOUNT_ID` | platform (`apps/platform`) | Vercel, Production | generation | Suspending a site does not reach the Worker; creating sites stays closed. | the Cloudflare account id (32 hex) |
| `CLOUDFLARE_KV_NAMESPACE_ID` | platform (`apps/platform`) | Vercel, Production | generation | Same as above. | the KV namespace id (32 hex) |
| `CLOUDFLARE_KV_API_TOKEN` | platform (`apps/platform`) | Vercel, Production, Sensitive | generation | Same as above. | secret (never in the repo) |
| `NEXT_PUBLIC_PREVIEW_ORIGIN` | platform (`apps/platform`) | Vercel, Production | generation | Previews point to the local runner (127.0.0.1); creating sites stays closed. | https://previa.brotasites.com |
| `EXPORT_SECRET` | platform (`apps/platform`) | Vercel, Production, Sensitive | generation | No "Baixar o site" link (E50: the link only opens 7 days after the payment, in Completo and Premium). | secret (never in the repo) |
| `CLOUDFLARE_ANALYTICS_API_TOKEN` | platform (`apps/platform`) | Vercel, Production | optional | Serviços shows the Worker requests and R2 usage as not configured (E52). | a read-only token (Account Analytics: Read) for the admin's Serviços page |
| `RESEND_API_KEY` | platform (`apps/platform`) | Vercel, Production | optional | No alert email: the team's alerts stay only in the panel's Hoje (E52). | re_… (Resend key with Sending access only) |
| `ALERT_EMAIL_TO` | platform (`apps/platform`) | Vercel, Production | optional | No alert email (E52). | the team's address (several, comma separated) |
| `ALERT_EMAIL_FROM` | platform (`apps/platform`) | Vercel, Production | optional | No alert email (E52). | alertas@brotasites.com.br (a sender on the domain verified in Resend) |
| `PAYMENTS_MODE` | platform (`apps/platform`) | Vercel, Production | optional | Approval and publishing are off. | stripe (E53); stub only outside production |
| `STRIPE_SECRET_KEY` | platform (`apps/platform`) | Vercel, Production and Preview, Sensitive | optional | With PAYMENTS_MODE=stripe, the Checkout stays closed. | sk_test_… until the owner turns live payments on, then sk_live_… (Production only) |
| `STRIPE_WEBHOOK_SECRET` | platform (`apps/platform`) | Vercel, Production and Preview, Sensitive | optional | With PAYMENTS_MODE=stripe, no payment is ever confirmed. | whsec_… of the endpoint for the same mode as the key |
| `STRIPE_LIVE` | platform (`apps/platform`) | Vercel, Production | optional | A live key is refused: only test payments run. | on, only in Production and only when the owner turns live payments on |
| `SUPABASE_FORWARD_IP` | platform (`apps/platform`) | Vercel, Production | optional | Supabase's per-IP limits see Vercel's IPs. | true once IP forwarding is on in Supabase |
| `AI_DAILY_BUDGET_USD` | platform (`apps/platform`) | Vercel, Production | optional | Default 20. | 20 (default) |
| `AI_BUDGET_ALERT_RATIO` | platform (`apps/platform`) | Vercel, Production | optional | Default 0.8. | 0.8 (default) |
| `AI_ROUNDS_PER_SITE_PER_DAY` | platform (`apps/platform`) | Vercel, Production | optional | Default 20. | 20 (default) |
| `AI_ROUNDS_PER_ACCOUNT_PER_DAY` | platform (`apps/platform`) | Vercel, Production | optional | Default 40. | 40 (default) |
| `NEXT_PUBLIC_CONTACT_EMAIL` | platform (`apps/platform`) | Vercel, Production | optional | Default from the platform's host. | contato@brotasites.com.br (default) |
| `NEXT_PUBLIC_PRIVACY_EMAIL` | platform (`apps/platform`) | Vercel, Production | optional | Default from the platform's host. | privacidade@brotasites.com.br (default) |
| `NEXT_PUBLIC_ABUSE_EMAIL` | platform (`apps/platform`) | Vercel, Production | optional | Default from the platform's host. | abuso@brotasites.com.br (default) |
| `DOMAINS_MODE` | platform (`apps/platform`) | Vercel, Production | optional | Domains connected before E59 are not checked nor dropped at the hosting. | cloudflare while a client's connected domain exists (E25; none is connected since E59) |
| `CLOUDFLARE_SAAS_ZONE_ID` | platform (`apps/platform`) | Vercel, Production | optional | Only with DOMAINS_MODE=cloudflare. | the brotasites.com zone id |
| `CLOUDFLARE_SAAS_API_TOKEN` | platform (`apps/platform`) | Vercel, Production, Sensitive | optional | Only with DOMAINS_MODE=cloudflare. | secret (never in the repo) |
| `CUSTOM_DOMAIN_TARGET` | platform (`apps/platform`) | Vercel, Production | optional | Default clientes.<BASE_DOMAIN>. | clientes.brotasites.com (default) |

### trigger

| Variable | Read by | Where to set it | Need | Without it | Production value |
|---|---|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | jobs (`apps/jobs`) | Trigger.dev, prod env | required | Every job fails at start. | https://<project>.supabase.co (or SUPABASE_URL) |
| `SUPABASE_SECRET_KEY` | jobs (`apps/jobs`) | Trigger.dev, prod env (secret) | required | Every job fails at start. | secret (never in the repo) |
| `AI_MODE` | jobs (`apps/jobs`) | Trigger.dev, prod env | required | Simulated AI: placeholder texts, never for clients. | `live` |
| `AI_MODEL_ID` | jobs (`apps/jobs`) | Trigger.dev, prod env | required | With AI_MODE=live, every job fails. | claude-opus-5-5 (decision of E8) |
| `ANTHROPIC_API_KEY` | jobs (`apps/jobs`) | Trigger.dev, prod env (secret) | required | With AI_MODE=live, every job fails. | secret (never in the repo) |
| `AI_COPY_EDITOR` | jobs (`apps/jobs`) | Trigger.dev, prod env | optional | Default on: with AI_MODE=live the text gets the editor's second pass (E41). | true (default); false turns the editor off |
| `AI_MODEL_BRIEF` | jobs (`apps/jobs`) | Trigger.dev, prod env | optional | The task uses AI_MODEL_ID. | the evaluator's recommendation (docs/ai-evals) |
| `AI_MODEL_DIRECTIONS` | jobs (`apps/jobs`) | Trigger.dev, prod env | optional | The task uses AI_MODEL_ID. | the evaluator's recommendation (docs/ai-evals) |
| `AI_MODEL_COPY` | jobs (`apps/jobs`) | Trigger.dev, prod env | optional | The task uses AI_MODEL_ID. | the evaluator's recommendation (docs/ai-evals) |
| `AI_MODEL_ASSETS` | jobs (`apps/jobs`) | Trigger.dev, prod env | optional | The task uses AI_MODEL_ID. | the evaluator's recommendation (docs/ai-evals) |
| `AI_MODEL_CLASSIFY` | jobs (`apps/jobs`) | Trigger.dev, prod env | optional | The task uses AI_MODEL_ID. | the evaluator's recommendation (docs/ai-evals) |
| `AI_MODEL_CRITIC_FIRST` | jobs (`apps/jobs`) | Trigger.dev, prod env | optional | The task uses AI_MODEL_ID. | the evaluator's recommendation (docs/ai-evals) |
| `AI_MODEL_CRITIC_FINAL` | jobs (`apps/jobs`) | Trigger.dev, prod env | optional | The task uses AI_MODEL_ID. | the evaluator's recommendation (docs/ai-evals) |
| `AI_MODEL_COMPLIANCE` | jobs (`apps/jobs`) | Trigger.dev, prod env | optional | The task uses AI_MODEL_ID. | the evaluator's recommendation (docs/ai-evals) |
| `AI_MODEL_REPAIR` | jobs (`apps/jobs`) | Trigger.dev, prod env | optional | The task uses AI_MODEL_ID. | the evaluator's recommendation (docs/ai-evals) |
| `AI_EFFORT` | jobs (`apps/jobs`) | Trigger.dev, prod env | optional | Default medium. | medium (default) |
| `CLOUDFLARE_ACCOUNT_ID` | jobs (`apps/jobs`) | Trigger.dev, prod env | required | Previews and sites cannot be stored: the job stops. | the Cloudflare account id |
| `R2_ACCESS_KEY_ID` | jobs (`apps/jobs`) | Trigger.dev, prod env (secret) | required | Same as above. | secret (never in the repo) |
| `R2_SECRET_ACCESS_KEY` | jobs (`apps/jobs`) | Trigger.dev, prod env (secret) | required | Same as above. | secret (never in the repo) |
| `R2_BUCKET` | jobs (`apps/jobs`) | Trigger.dev, prod env | optional | Default brotasites-sites. | brotasites-sites (default) |
| `CLOUDFLARE_KV_NAMESPACE_ID` | jobs (`apps/jobs`) | Trigger.dev, prod env | required | Published sites and previews never reach the Worker. | the KV namespace id |
| `CLOUDFLARE_KV_API_TOKEN` | jobs (`apps/jobs`) | Trigger.dev, prod env (secret) | required | Same as above. | secret (never in the repo) |
| `BASE_DOMAIN` | jobs (`apps/jobs`) | Trigger.dev, prod env | required | Sites are built for sites.localhost. | brotasites.com |
| `PLATFORM_CRON_URL` | jobs (`apps/jobs`) | Trigger.dev, prod env | optional | Service usage is collected only by the daily Vercel cron (E52). | https://brotasites.com.br (with CRON_SECRET, the same as Vercel's) |
| `AI_CODE_VARIANTS` | jobs (`apps/jobs`) | Trigger.dev, prod env | optional | Default false. | false (default) |

### worker

| Variable | Read by | Where to set it | Need | Without it | Production value |
|---|---|---|---|---|---|
| `BASE_DOMAIN` | sites Worker (`apps/sites-worker`) | `apps/sites-worker/wrangler.jsonc` | required | The Worker answers for the wrong domain. | brotasites.com (wrangler.jsonc vars) |
| `PLATFORM_URL` | sites Worker (`apps/sites-worker`) | `apps/sites-worker/wrangler.jsonc` | required | The bare sites domain redirects nowhere. | https://brotasites.com.br (wrangler.jsonc vars) |
| `KV_NAMESPACE_ID` | sites Worker (`apps/sites-worker`) | `apps/sites-worker/wrangler.jsonc` | required | wrangler deploy fails. | the HOSTING namespace id in wrangler.jsonc (not zeros) |
| `WORKERS_DEV` | sites Worker (`apps/sites-worker`) | `apps/sites-worker/wrangler.jsonc` | required | wrangler deploy needs the account's workers.dev subdomain and, unattended, stops asking to register one. | `false` |
| `ACCOUNT_ID` | sites Worker (`apps/sites-worker`) | `apps/sites-worker/wrangler.jsonc` | required | wrangler deploy asks which account to use. | the Cloudflare account id in wrangler.jsonc (an identifier, not a secret) |
| `EXPORT_SECRET` | sites Worker (`apps/sites-worker`) | Cloudflare dashboard, the Worker's Variables and Secrets (type Secret) | generation | "Baixar o site" links are refused. | secret (never in the repo) |

### github

Read by the deploy workflows only (`.github/workflows/deploy-worker.yml`, `deploy-jobs.yml`), in the repository's `production` environment (Settings > Environments > production). No script reads them; `pnpm check:launch --target github` lists them.

| Name | Kind | Workflow | What it is |
|---|---|---|---|
| `CLOUDFLARE_API_TOKEN` | secret | Deploy Worker | Cloudflare API token from the "Edit Cloudflare Workers" template, limited to the account and to the `brotasites.com` zone. |
| `CLOUDFLARE_ACCOUNT_ID` | secret | Deploy Worker | The Cloudflare account id (the same as in `wrangler.jsonc`; as a secret, GitHub masks it in the logs). |
| `TRIGGER_ACCESS_TOKEN` | secret | Deploy jobs | A Trigger.dev API key of the project's Production environment with the "Deploy only" preset (`tr_prod_…`). A personal access token (`tr_pat_…`) also works, but ties deploys to one person. |
| `TRIGGER_PROJECT_REF` | variable | Deploy jobs | The Trigger.dev project ref (`proj_…`). Not a secret: a variable, so it shows in the logs. |

## Stripe end-to-end test (E53)

Run it in **test mode** once steps (a) to (c) of "Payments with Stripe" (`docs/owner-steps.md`) are done, and again in live mode with step (f). Nothing in it needs a machine with the project: a browser, the platform and Stripe's Dashboard. Test card `4242 4242 4242 4242`, any future date, any CVC; test CPF for Pix `000.000.000-00` (Stripe's docs).

1. **Card.** Create a test site, approve a direction, choose a plan, **Pagar**. Stripe's page opens in Portuguese with card and Pix (no boleto). Pay with the test card. Expect: back on the payment page, "Confirmando" for a few seconds, then paid; the site goes to publishing; Meus sites shows it.
2. **The tab closed in the middle.** Start another payment, pay, and close the tab before it comes back. Expect: the payment still turns paid and the site publishes (the confirmation comes only from Stripe's webhook, never from the return page).
3. **Pix authorized.** Pay with Pix, the test CPF, **Simulate scan** > authorize. Expect: "Pix aguardando" with the code's expiry while waiting, then paid without reloading.
4. **Pix expired.** Same, but **Simulate scan** > expire. Expect: "Tentar de novo" opens a new Checkout; nothing was charged.
5. **Cancel.** On Stripe's page, go back without paying. Expect: "nada foi cobrado" and **Pagar** again.
6. **The browser decides nothing.** In the browser's tools, change the amount, the plan or the payment id in the request to `/api/payments/…/checkout`, or open `/meus-sites/…/pagamento?volta=ok` without paying. Expect: the charge stays the plan's real price, and nothing becomes paid.
7. **Refund.** Client: Meus sites > the site > **Desistir da compra**. Team: the site's admin page > "Desistência e reembolsos" > **Reembolsar na Stripe** > confirm. Expect: refunded in the panel and in Stripe; the client sees the notice; a second click does nothing more.
8. **Refund in Stripe's Dashboard.** Refund another test payment directly in Stripe. Expect: the site's admin page lists it ("Reembolso feito no painel da Stripe"), the team gets a notice in Hoje, the site stays as it was.
9. **Dispute (card).** Pay with Stripe's test card `4000 0000 0000 0259` (payment succeeds, then a fraudulent dispute is created; docs.stripe.com/testing, checked 2026-12-06) and check Hoje lists the dispute. In Stripe, answer it with the evidence text `winning_evidence` (or `losing_evidence`) and check Hoje records how it ended.
10. **Reconciliation.** The next morning (after 09:13 UTC) Hoje shows no "Conciliação" item, or only for what steps 8 and 9 left on purpose.
11. **Keys and logs.** Vercel's runtime logs and the screenshots show no `sk_`, `rk_` or `whsec_` value; Saúde shows the mode (test or live) that matches the key.

**Result:** not run yet (2026-12-06). It needs the owner's Stripe test keys and the webhook endpoint (steps (a) and (b)); Claude's session cannot reach Stripe's pages through its network proxy. The same flows run on every pull request with Stripe-shaped fixtures and a fake Stripe in Playwright (`apps/platform/e2e/payment*.spec.ts`, `admin-takedown.spec.ts`). When run, write here the date, the mode, and each step as passed or failed.

## Launch readiness audit (2026-12-08)

Read-only end-to-end check of payments and domains by Claude Code, at the owner's request, after Stripe live mode was turned on. The real payment and refund test (above) is still postponed.

**Payments: ready, not yet proven with real money.**
- Vercel Production has `PAYMENTS_MODE`, `STRIPE_LIVE=on`, a restricted live key and the live webhook secret (names and dates checked, values never read). An unsigned POST to `/api/payments/stripe/webhook` answers 400, so the live key is accepted.
- All migrations are applied in production, including the Stripe ones. CI is green on `main`. Supabase security advisors: no errors; 24 service-only tables with RLS and no policies (by design); leaked password protection is off: Supabase offers it only on the Pro plan and above (supabase.com/docs/guides/auth/password-security, checked 2026-12-08), so it waits for the move to Pro; until then the sign-up form already rates common passwords as "Fraca".
- Owner checks still open: card and Pix on in live mode; payout bank and schedule; two-step verification on the Stripe account; the restricted key can read Balance transactions (the webhook expands `balance_transaction`); Vercel Pro before charging (Hobby is non-commercial); legal review (`legalReviewed: false`); NFS-e with the accountant; the team's two-step verification; `PLATFORM_CRON_URL` and `CRON_SECRET` in Trigger.dev for the daily Stripe reconciliation.

**Domains (state of 2026-12-08; since E59 a client no longer connects a domain, BrotaSites registers it).**
- Found `DOMAINS_REGISTRAR_MODE=sandbox` in production while real payments were on: a paying client would have been offered a registration that stops at "registered" at Cloudflare's test mirror. Set to `off` and redeployed the same day (owner-steps 9b).
- Cloudflare: zone `brotasites.com` active, proxied `A *` and `A @`, Worker routes on `brotasites.com/*` and `*.brotasites.com/*`, SaaS fallback origin `clientes.brotasites.com` active, no custom hostnames yet. The registrar list holds only `brotasites.com`. Not tested with a real client domain yet.
- **2026-12-22: automated registration is on** (`live`), with the owner's explicit OK, set by Claude Code in Vercel with `DOMAINS_HOSTING=cloudflare`, `DOMAINS_MAX_PER_DAY=2` and `DOMAINS_MAX_PRICE_USD=20`. The variable had been `on` since 2026-12-17, a value that means off. No order existed at that moment. Not tested yet: the first real registration (owner-steps 10 (h)); the card, the contact and the agreement (10 (a) and (b)) are for the owner to check.
- Before that (E54 PR 4) it was ready, not on. Done in E54: the renewal payment flow (PRs 1 and 2), the domain routine every 15 minutes on Trigger.dev under a lock (PR 3), the launch locks (`.com` only, `registerWhen: "afterGuarantee"`, `DOMAINS_MAX_PER_DAY=2`) and the read-only checks (PR 4, `docs/hosting.md`, "Ready for `live`"). Still open: the zone limit per account (to verify), the token's minimal permission (to verify), and the owner's list in `docs/owner-steps.md`, step 10 (payment method, `DOMAIN_REGISTRANT_*`, `DOMAINS_HOSTING=cloudflare`, one real test domain).
- New variables (E54): `DOMAINS_MAX_PER_DAY=2` (Vercel); `PLATFORM_CRON_URL` and `CRON_SECRET` in Trigger.dev Production (set by the owner). No other variable is needed for the renewal: it uses the Stripe keys of E53.

## Turnstile on the account pages (E44, 2026-11-17)

- **What happened:** on `/entrar` the owner got "Confirme que você não é um robô e tente de novo." and no check showed. The widget runs in "interaction-only" (invisible), and when it failed (script blocked, domain not in the widget's hostnames, wrong site key) the page hid it and sent the form without a token. "Reenviar e-mail de confirmação" never sent a token at all, so it always failed with Turnstile on.
- **The fix:** the widget has visible states: "Verificando…" on the button, a message and "Tentar de novo" on failure, the widget shown when no token comes in 8 seconds, an expired token renewed by itself. The forms (entrar, cadastro, esqueci a senha, conta, entrar/equipe, and the resend) no longer send without a token. The server says apart "no token" from "token refused by Supabase". The team panel shows the check's state and `pnpm check:launch` warns about `off`, `simulated` and test keys.
- **Still to check by the owner** (only the owner reaches these): the steps in `docs/owner-steps.md`, "Accounts (E15)" step 4, and its symptom table.

## Divergences found (2026-11-12)

Between what the code reads and what `.env.example` and `docs/owner-steps.md` said before this step:

- **Read by the code, missing from `docs/owner-steps.md`:** `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (Vercel, required), the Worker's KV id in `wrangler.jsonc` and `CLOUDFLARE_API_TOKEN` (needed by `wrangler deploy`). Added in E34; since E35 the token is a GitHub secret.
- **Not in `.env.example`, by design:** the Worker's `BASE_DOMAIN`, `PLATFORM_URL` and KV id live in `apps/sites-worker/wrangler.jsonc`, not in an env file.
- **In `.env.example`, not production settings:** `LOCAL_PREVIEWS_DIR` and `LOCAL_PREVIEWS_PORT` (local runner only) and `TRIGGER_PROJECT_REF` (read by `trigger.config.ts` when deploying, not at run time; since E35 a GitHub variable).
- **In `docs/owner-steps.md`, not environment variables:** `TRIGGER_PROJECT_REF` (a deploy-time setting, see above) and `TERMS_VERSION` (a constant in `src/lib/auth/schemas.ts`, correctly described there as code). Nothing to set in production for either.
- **Owner-reported Vercel variables:** see the note under "Services".
- **Where generation is checked:** the platform only sees Vercel's variables. `generationReady()` checks those; the AI and R2 variables live on Trigger.dev and are checked only by `pnpm check:launch --target trigger`. If Trigger.dev is misconfigured, jobs fail there; the stuck-job notice (15 minutes) and the client's "Tentar de novo" cover that case.

### Changed in E35 (2026-11-12)

- The Worker's `EXPORT_SECRET` moved from `wrangler secret put` to the Cloudflare dashboard, and `CLOUDFLARE_API_TOKEN` from the owner's shell to GitHub: nothing is deployed from a personal machine.
- `wrangler.jsonc` now has the real account id, the real KV id and the routes. Because `wrangler dev` rewrites every request to the first route's host, `pnpm --filter @brotasites/sites-worker dev` and the Miniflare test run a copy without the routes (`apps/sites-worker/dev/local-config.ts`).
- The owner reported the CAPTCHA on in Supabase. If `NEXT_PUBLIC_CAPTCHA_MODE=off` is still in Vercel while Supabase requires a CAPTCHA token, sign-in and sign-up fail (Supabase asks for a token the page never sends). Check it with `pnpm check:launch --target vercel --env <file>`: the Turnstile key must be there and the mode empty.

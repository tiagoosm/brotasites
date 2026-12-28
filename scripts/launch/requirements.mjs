// What each place BrotaSites runs in needs from the environment (E34): the single list behind
// `pnpm check:launch` and docs/launch-status.md. It was written from what the code reads
// (process.env in apps/platform, apps/jobs, apps/sites-worker and packages/*), not from the
// docs. Pure: no file, network or process access here, so it is tested on its own.
//
// need:
//   required    the target does not work without it
//   generation  creating sites needs it (the platform refuses to create without it, E34)
//   launch      needed before accepting real clients, not before testing
//   optional    a default applies; set it only to change that default
// secret: the value is never printed, only "presente" or "faltando".

/** @typedef {"vercel" | "trigger" | "worker"} Target */
/** @typedef {"required" | "generation" | "launch" | "optional"} Need */
/**
 * @typedef {object} Variable
 * @property {string} name
 * @property {Target} target
 * @property {Need} need
 * @property {boolean} secret
 * @property {string} expected  the value or kind of value expected in production (never a secret)
 * @property {string} without   what happens without it
 * @property {string} step      the owner's step that sets it (docs/launch-status.md)
 * @property {string} [mustBe]  an exact value production needs
 * @property {string} [manual]  set by hand where this script cannot read it: where to check it
 */

/** @type {Variable[]} */
export const VARIABLES = [
  // Vercel: the platform (apps/platform). ---------------------------------------------------
  {
    name: "NEXT_PUBLIC_SUPABASE_URL",
    target: "vercel",
    need: "required",
    secret: false,
    expected: "https://<project>.supabase.co",
    without: "No sign-in, no account pages.",
    step: "vercel-base",
  },
  {
    name: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    target: "vercel",
    need: "required",
    secret: false,
    expected: "sb_publishable_…",
    without: "No sign-in, no account pages.",
    step: "vercel-base",
  },
  {
    name: "SUPABASE_SECRET_KEY",
    target: "vercel",
    need: "required",
    secret: true,
    expected: "sb_secret_…",
    without: "Account creation, sites, the team's panel and the cron fail (503).",
    step: "vercel-base",
  },
  {
    name: "NEXT_PUBLIC_PLATFORM_URL",
    target: "vercel",
    need: "required",
    secret: false,
    expected: "https://brotasites.com.br",
    without: "The production build stops (E28).",
    step: "vercel-base",
  },
  {
    name: "NEXT_PUBLIC_BASE_DOMAIN",
    target: "vercel",
    need: "required",
    secret: false,
    expected: "brotasites.com",
    without: "The production build stops (E28); creating sites stays closed (E34).",
    step: "vercel-base",
  },
  {
    name: "NEXT_PUBLIC_ADMIN_HOST",
    target: "vercel",
    need: "optional",
    secret: false,
    expected: "admin.brotasites.com.br",
    without: "/admin stays on the platform's address.",
    step: "vercel-base",
  },
  {
    name: "CRON_SECRET",
    target: "vercel",
    need: "required",
    secret: true,
    expected: "a long random string",
    without: "The daily keep-alive is refused, and Supabase Free may pause.",
    step: "vercel-base",
  },
  {
    name: "NEXT_PUBLIC_TURNSTILE_SITE_KEY",
    target: "vercel",
    need: "launch",
    secret: false,
    expected: "0x… (Turnstile site key)",
    without:
      "With NEXT_PUBLIC_CAPTCHA_MODE=off: no bot protection; without both, sign-in and sign-up are refused in production.",
    step: "turnstile",
  },
  {
    name: "NEXT_PUBLIC_CAPTCHA_MODE",
    target: "vercel",
    need: "optional",
    secret: false,
    expected: "off (only until Turnstile), then empty",
    without:
      'With no Turnstile key either: sign-in and sign-up refused in production. Never "simulated" there.',
    step: "vercel-base",
  },
  {
    name: "TRIGGER_SECRET_KEY",
    target: "vercel",
    need: "generation",
    secret: true,
    expected: "tr_prod_…",
    without: "No job ever starts: creating sites stays closed (E34).",
    step: "vercel-generation",
  },
  {
    name: "CLOUDFLARE_ACCOUNT_ID",
    target: "vercel",
    need: "generation",
    secret: false,
    expected: "the Cloudflare account id (32 hex)",
    without: "Suspending a site does not reach the Worker; creating sites stays closed.",
    step: "vercel-generation",
  },
  {
    name: "CLOUDFLARE_KV_NAMESPACE_ID",
    target: "vercel",
    need: "generation",
    secret: false,
    expected: "the KV namespace id (32 hex)",
    without: "Same as above.",
    step: "vercel-generation",
  },
  {
    name: "CLOUDFLARE_KV_API_TOKEN",
    target: "vercel",
    need: "generation",
    secret: true,
    expected: "a token that only edits that namespace",
    without: "Same as above.",
    step: "vercel-generation",
  },
  {
    name: "NEXT_PUBLIC_PREVIEW_ORIGIN",
    target: "vercel",
    need: "generation",
    secret: false,
    expected: "https://previa.brotasites.com",
    without: "Previews point to the local runner (127.0.0.1); creating sites stays closed.",
    step: "vercel-generation",
  },
  {
    name: "EXPORT_SECRET",
    target: "vercel",
    need: "generation",
    secret: true,
    expected: "a long random string, the same as the Worker's",
    without: 'No "Baixar o site" link.',
    step: "vercel-generation",
  },
  {
    name: "CLOUDFLARE_ANALYTICS_API_TOKEN",
    target: "vercel",
    need: "optional",
    secret: true,
    expected: "a read-only token (Account Analytics: Read) for the admin's Serviços page",
    without: "Serviços shows the Worker requests and R2 usage as not configured (E52).",
    step: "vercel-base",
  },
  {
    name: "RESEND_API_KEY",
    target: "vercel",
    need: "optional",
    secret: true,
    expected: "re_… (Resend key with Sending access only)",
    without: "No alert email: the team's alerts stay only in the panel's Hoje (E52).",
    step: "vercel-base",
  },
  {
    name: "ALERT_EMAIL_TO",
    target: "vercel",
    need: "optional",
    secret: false,
    expected: "the team's address (several, comma separated)",
    without: "No alert email (E52).",
    step: "vercel-base",
  },
  {
    name: "ALERT_EMAIL_FROM",
    target: "vercel",
    need: "optional",
    secret: false,
    expected: "alertas@brotasites.com.br (a sender on the domain verified in Resend)",
    without: "No alert email (E52).",
    step: "vercel-base",
  },
  {
    name: "PAYMENTS_MODE",
    target: "vercel",
    need: "optional",
    secret: false,
    expected: "stripe (E53); stub only outside production",
    without: "Approval and publishing are off.",
    step: "payments",
  },
  {
    name: "STRIPE_SECRET_KEY",
    target: "vercel",
    need: "optional",
    secret: true,
    expected: "sk_test_... until the owner turns live payments on, then sk_live_...",
    without: "With PAYMENTS_MODE=stripe, the Checkout stays closed.",
    step: "payments",
  },
  {
    name: "STRIPE_WEBHOOK_SECRET",
    target: "vercel",
    need: "optional",
    secret: true,
    expected: "whsec_... from the webhook endpoint in Stripe's Dashboard",
    without: "With PAYMENTS_MODE=stripe, no payment is ever confirmed.",
    step: "payments",
  },
  {
    name: "STRIPE_LIVE",
    target: "vercel",
    need: "optional",
    secret: false,
    expected: "on, only in Production and only when the owner turns live payments on",
    without: "A live key is refused: only test payments run.",
    step: "payments",
  },
  {
    name: "SUPABASE_FORWARD_IP",
    target: "vercel",
    need: "optional",
    secret: false,
    expected: "true once IP forwarding is on in Supabase",
    without: "Supabase's per-IP limits see Vercel's IPs.",
    step: "vercel-base",
  },
  {
    name: "AI_DAILY_BUDGET_USD",
    target: "vercel",
    need: "optional",
    secret: false,
    expected: "20 (default)",
    without: "Default 20.",
    step: "vercel-base",
  },
  {
    name: "AI_BUDGET_ALERT_RATIO",
    target: "vercel",
    need: "optional",
    secret: false,
    expected: "0.8 (default)",
    without: "Default 0.8.",
    step: "vercel-base",
  },
  {
    name: "AI_ROUNDS_PER_SITE_PER_DAY",
    target: "vercel",
    need: "optional",
    secret: false,
    expected: "20 (default)",
    without: "Default 20.",
    step: "vercel-base",
  },
  {
    name: "AI_ROUNDS_PER_ACCOUNT_PER_DAY",
    target: "vercel",
    need: "optional",
    secret: false,
    expected: "40 (default)",
    without: "Default 40.",
    step: "vercel-base",
  },
  {
    name: "NEXT_PUBLIC_CONTACT_EMAIL",
    target: "vercel",
    need: "optional",
    secret: false,
    expected: "contato@brotasites.com.br (default)",
    without: "Default from the platform's host.",
    step: "vercel-base",
  },
  {
    name: "NEXT_PUBLIC_PRIVACY_EMAIL",
    target: "vercel",
    need: "optional",
    secret: false,
    expected: "privacidade@brotasites.com.br (default)",
    without: "Default from the platform's host.",
    step: "vercel-base",
  },
  {
    name: "NEXT_PUBLIC_ABUSE_EMAIL",
    target: "vercel",
    need: "optional",
    secret: false,
    expected: "abuso@brotasites.com.br (default)",
    without: "Default from the platform's host.",
    step: "vercel-base",
  },
  {
    name: "DOMAINS_MODE",
    target: "vercel",
    need: "optional",
    secret: false,
    expected:
      "cloudflare while a client's connected domain exists (E25; none is connected since E59)",
    without: "Domains connected before E59 are not checked nor dropped at the hosting.",
    step: "client-domains",
  },
  {
    name: "DOMAINS_HOSTING",
    target: "vercel",
    need: "optional",
    secret: false,
    expected: "empty (simulated) until the managed domains are set up (E51), then cloudflare",
    without:
      "Managed domains (the plans' own domain) use the simulated hosting: nothing real is created.",
    step: "client-domains",
  },
  {
    name: "CLOUDFLARE_ZONES_API_TOKEN",
    target: "vercel",
    need: "optional",
    secret: true,
    expected:
      "a token for zones, DNS and Workers custom domains on the account (permissions to verify, E51)",
    without: "Only with DOMAINS_HOSTING=cloudflare.",
    step: "client-domains",
  },
  {
    name: "SITES_WORKER_NAME",
    target: "vercel",
    need: "optional",
    secret: false,
    expected: "brotasites-sites (default): the Worker managed domains are attached to (E51)",
    without: "Default brotasites-sites.",
    step: "client-domains",
  },
  {
    name: "DOMAINS_REGISTRAR_MODE",
    target: "vercel",
    need: "optional",
    secret: false,
    expected:
      "off until the owner turns real registrations on (docs/owner-steps.md, Managed domains, step 10), then live",
    without: "Managed domains use the simulated registrar: nothing is registered or paid.",
    step: "managed-domains",
  },
  {
    name: "DOMAINS_MAX_PER_DAY",
    target: "vercel",
    need: "optional",
    secret: false,
    expected: "2 at launch (E54)",
    without: "Default 2 domain orders in 24 hours.",
    step: "managed-domains",
  },
  {
    name: "DOMAINS_MAX_PRICE_USD",
    target: "vercel",
    need: "optional",
    secret: false,
    expected: "20",
    without: "Default USD 20 per domain; pricier ones are refused.",
    step: "managed-domains",
  },
  {
    name: "CLOUDFLARE_REGISTRAR_API_TOKEN",
    target: "vercel",
    need: "optional",
    secret: true,
    expected: "a token with Cloudflare Registrar permissions on the account (name to verify)",
    without: "Only with DOMAINS_REGISTRAR_MODE=live: .com orders wait and the team is alerted.",
    step: "managed-domains",
  },
  {
    name: "OPENSRS_USERNAME",
    target: "vercel",
    need: "optional",
    secret: false,
    expected: "the OpenSRS reseller username",
    without: "Only with DOMAINS_REGISTRAR_MODE=live: .com.br orders wait and the team is alerted.",
    step: "managed-domains",
  },
  {
    name: "OPENSRS_API_KEY",
    target: "vercel",
    need: "optional",
    secret: true,
    expected: "the OpenSRS reseller key",
    without: "Only with DOMAINS_REGISTRAR_MODE=live: .com.br orders wait and the team is alerted.",
    step: "managed-domains",
  },
  {
    name: "OPENSRS_HOST",
    target: "vercel",
    need: "optional",
    secret: false,
    expected: "rr-n1-tor.opensrs.net (live) or horizon.opensrs.net (test)",
    without: "Only with DOMAINS_REGISTRAR_MODE=live: .com.br orders wait and the team is alerted.",
    step: "managed-domains",
  },
  {
    name: "DOMAIN_REGISTRANT_CNPJ",
    target: "vercel",
    need: "optional",
    secret: true,
    expected: "the holder data (BrotaSites as a company), checked at start",
    without: "Only with DOMAINS_REGISTRAR_MODE=live: registrations wait and the team is alerted.",
    step: "managed-domains",
  },
  {
    name: "DOMAIN_REGISTRANT_ORGANIZATION",
    target: "vercel",
    need: "optional",
    secret: true,
    expected: "the holder data (BrotaSites as a company), checked at start",
    without: "Only with DOMAINS_REGISTRAR_MODE=live: registrations wait and the team is alerted.",
    step: "managed-domains",
  },
  {
    name: "DOMAIN_REGISTRANT_FIRST_NAME",
    target: "vercel",
    need: "optional",
    secret: true,
    expected: "the holder data (BrotaSites as a company), checked at start",
    without: "Only with DOMAINS_REGISTRAR_MODE=live: registrations wait and the team is alerted.",
    step: "managed-domains",
  },
  {
    name: "DOMAIN_REGISTRANT_LAST_NAME",
    target: "vercel",
    need: "optional",
    secret: true,
    expected: "the holder data (BrotaSites as a company), checked at start",
    without: "Only with DOMAINS_REGISTRAR_MODE=live: registrations wait and the team is alerted.",
    step: "managed-domains",
  },
  {
    name: "DOMAIN_REGISTRANT_ADDRESS",
    target: "vercel",
    need: "optional",
    secret: true,
    expected: "the holder data (BrotaSites as a company), checked at start",
    without: "Only with DOMAINS_REGISTRAR_MODE=live: registrations wait and the team is alerted.",
    step: "managed-domains",
  },
  {
    name: "DOMAIN_REGISTRANT_CITY",
    target: "vercel",
    need: "optional",
    secret: true,
    expected: "the holder data (BrotaSites as a company), checked at start",
    without: "Only with DOMAINS_REGISTRAR_MODE=live: registrations wait and the team is alerted.",
    step: "managed-domains",
  },
  {
    name: "DOMAIN_REGISTRANT_STATE",
    target: "vercel",
    need: "optional",
    secret: true,
    expected: "the holder data (BrotaSites as a company), checked at start",
    without: "Only with DOMAINS_REGISTRAR_MODE=live: registrations wait and the team is alerted.",
    step: "managed-domains",
  },
  {
    name: "DOMAIN_REGISTRANT_POSTAL_CODE",
    target: "vercel",
    need: "optional",
    secret: true,
    expected: "the holder data (BrotaSites as a company), checked at start",
    without: "Only with DOMAINS_REGISTRAR_MODE=live: registrations wait and the team is alerted.",
    step: "managed-domains",
  },
  {
    name: "DOMAIN_REGISTRANT_PHONE",
    target: "vercel",
    need: "optional",
    secret: true,
    expected: "the holder data (BrotaSites as a company), checked at start",
    without: "Only with DOMAINS_REGISTRAR_MODE=live: registrations wait and the team is alerted.",
    step: "managed-domains",
  },
  {
    name: "DOMAIN_REGISTRANT_EMAIL",
    target: "vercel",
    need: "optional",
    secret: true,
    expected: "the holder data (BrotaSites as a company), checked at start",
    without: "Only with DOMAINS_REGISTRAR_MODE=live: registrations wait and the team is alerted.",
    step: "managed-domains",
  },
  {
    name: "CLOUDFLARE_SAAS_ZONE_ID",
    target: "vercel",
    need: "optional",
    secret: false,
    expected: "the brotasites.com zone id",
    without: "Only with DOMAINS_MODE=cloudflare.",
    step: "client-domains",
  },
  {
    name: "CLOUDFLARE_SAAS_API_TOKEN",
    target: "vercel",
    need: "optional",
    secret: true,
    expected: "a token for that zone's custom hostnames",
    without: "Only with DOMAINS_MODE=cloudflare.",
    step: "client-domains",
  },
  {
    name: "CUSTOM_DOMAIN_TARGET",
    target: "vercel",
    need: "optional",
    secret: false,
    expected: "clientes.brotasites.com (default)",
    without: "Default clientes.<BASE_DOMAIN>.",
    step: "client-domains",
  },

  // Trigger.dev: the jobs (apps/jobs, with packages/ai, generator, templates, reviewer). ------
  {
    name: "NEXT_PUBLIC_SUPABASE_URL",
    target: "trigger",
    need: "required",
    secret: false,
    expected: "https://<project>.supabase.co (or SUPABASE_URL)",
    without: "Every job fails at start.",
    step: "trigger",
  },
  {
    name: "SUPABASE_SECRET_KEY",
    target: "trigger",
    need: "required",
    secret: true,
    expected: "sb_secret_…",
    without: "Every job fails at start.",
    step: "trigger",
  },
  {
    name: "AI_MODE",
    target: "trigger",
    need: "required",
    secret: false,
    expected: "live",
    mustBe: "live",
    without: "Simulated AI: placeholder texts, never for clients.",
    step: "trigger",
  },
  {
    name: "AI_MODEL_ID",
    target: "trigger",
    need: "required",
    secret: false,
    expected: "claude-opus-5-5 (decision of E8)",
    without: "With AI_MODE=live, every job fails.",
    step: "trigger",
  },
  {
    name: "ANTHROPIC_API_KEY",
    target: "trigger",
    need: "required",
    secret: true,
    expected: "sk-ant-…",
    without: "With AI_MODE=live, every job fails.",
    step: "anthropic",
  },
  {
    name: "AI_EFFORT",
    target: "trigger",
    need: "optional",
    secret: false,
    expected: "medium (default)",
    without: "Default medium.",
    step: "trigger",
  },
  {
    name: "AI_COPY_EDITOR",
    target: "trigger",
    need: "optional",
    secret: false,
    expected: "true (default); false turns the editor off",
    without: "Default on: with AI_MODE=live the text gets the editor's second pass (E41).",
    step: "trigger",
  },
  {
    name: "AI_MAX_COST_PER_SITE_USD",
    target: "trigger",
    need: "optional",
    secret: false,
    expected: "2 (default)",
    without: "Default 2: past it a site's AI calls stop and the engine works alone (E56).",
    step: "trigger",
  },
  // E56: one model per task (packages/ai/src/config.ts), each falling back to AI_MODEL_ID.
  ...[
    "BRIEF",
    "DIRECTIONS",
    "COPY",
    "ASSETS",
    "CLASSIFY",
    "CRITIC_FIRST",
    "CRITIC_FINAL",
    "COMPLIANCE",
    "REPAIR",
    "LOGO_STYLE",
  ].map((task) => ({
    name: `AI_MODEL_${task}`,
    target: "trigger",
    need: "optional",
    secret: false,
    expected: "the evaluator's recommendation (docs/ai-evals)",
    without: "The task uses AI_MODEL_ID.",
    step: "trigger",
  })),
  // E64: the engine where the AI writes the page (apps/jobs/src/freeform/studio.ts).
  ...[
    ["SITE_ENGINE", '"drawn" or "catalog"', "New rounds of directions use the catalog."],
    ["AI_MODEL_DRAW", "claude-opus-5-6 (default)", "Samples and home pages use the default."],
    ["AI_MODEL_HELP", "claude-sonnet-5-6 (default)", "Inner pages and fixes use the default."],
    ["AI_EFFORT_DRAW", "medium (default)", "Default medium."],
    ["AI_EFFORT_HELP", "medium (default)", "Default medium."],
  ].map(([name, expected, without]) => ({
    name,
    target: "trigger",
    need: "optional",
    secret: false,
    expected,
    without,
    step: "trigger",
  })),
  {
    name: "CLOUDFLARE_ACCOUNT_ID",
    target: "trigger",
    need: "required",
    secret: false,
    expected: "the Cloudflare account id",
    without: "Previews and sites cannot be stored: the build job stops and names it (E46).",
    step: "trigger",
  },
  {
    name: "R2_ACCESS_KEY_ID",
    target: "trigger",
    need: "required",
    secret: true,
    expected: "R2 token's access key",
    without: "Same as above.",
    step: "cloudflare",
  },
  {
    name: "R2_SECRET_ACCESS_KEY",
    target: "trigger",
    need: "required",
    secret: true,
    expected: "R2 token's secret",
    without: "Same as above.",
    step: "cloudflare",
  },
  {
    name: "R2_BUCKET",
    target: "trigger",
    need: "optional",
    secret: false,
    expected: "brotasites-sites (default)",
    without: "Default brotasites-sites.",
    step: "trigger",
  },
  {
    name: "CLOUDFLARE_KV_NAMESPACE_ID",
    target: "trigger",
    need: "required",
    secret: false,
    expected: "the KV namespace id",
    without:
      "Published sites and previews never reach the Worker: the preview page does not open (the build job stops and names it, E46).",
    step: "trigger",
  },
  {
    name: "CLOUDFLARE_KV_API_TOKEN",
    target: "trigger",
    need: "required",
    secret: true,
    expected: "a token that only edits that namespace",
    without: "Same as above.",
    step: "cloudflare",
  },
  {
    name: "BASE_DOMAIN",
    target: "trigger",
    need: "required",
    secret: false,
    expected: "brotasites.com",
    without: "Sites are built for sites.localhost.",
    step: "trigger",
  },
  {
    name: "PLATFORM_CRON_URL",
    target: "trigger",
    need: "optional",
    secret: false,
    expected: "https://brotasites.com.br (with CRON_SECRET, the same as Vercel's)",
    without: "Service usage is collected only by the daily Vercel cron (E52).",
    step: "trigger",
  },
  {
    name: "AI_CODE_VARIANTS",
    target: "trigger",
    need: "optional",
    secret: false,
    expected: "false (default)",
    without: "Default false.",
    step: "trigger",
  },

  // The sites Worker (apps/sites-worker): wrangler.jsonc vars, a secret, and the deploy. --------
  {
    name: "BASE_DOMAIN",
    target: "worker",
    need: "required",
    secret: false,
    expected: "brotasites.com (wrangler.jsonc vars)",
    without: "The Worker answers for the wrong domain.",
    step: "cloudflare",
  },
  {
    name: "PLATFORM_URL",
    target: "worker",
    need: "required",
    secret: false,
    expected: "https://brotasites.com.br (wrangler.jsonc vars)",
    without: "The bare sites domain redirects nowhere.",
    step: "cloudflare",
  },
  {
    name: "KV_NAMESPACE_ID",
    target: "worker",
    need: "required",
    secret: false,
    expected: "the HOSTING namespace id in wrangler.jsonc (not zeros)",
    without: "wrangler deploy fails.",
    step: "cloudflare",
  },
  {
    name: "WORKERS_DEV",
    target: "worker",
    need: "required",
    secret: false,
    expected: "false in wrangler.jsonc: the Worker answers only on its routes (E35c)",
    without:
      "wrangler deploy needs the account's workers.dev subdomain and, unattended, stops asking to register one.",
    step: "cloudflare",
    mustBe: "false",
  },
  {
    name: "ACCOUNT_ID",
    target: "worker",
    need: "required",
    secret: false,
    expected: "the Cloudflare account id in wrangler.jsonc (an identifier, not a secret)",
    without: "wrangler deploy asks which account to use.",
    step: "cloudflare",
  },
  {
    name: "EXPORT_SECRET",
    target: "worker",
    need: "generation",
    secret: true,
    expected: "set once in the Cloudflare dashboard (same value as Vercel's)",
    without: '"Baixar o site" links are refused.',
    step: "cloudflare",
    manual:
      "no painel do Cloudflare (Workers & Pages > brotasites-sites > Settings > Variables and Secrets)",
  },
];

/** The owner's steps, in order, in Portuguese: what each one unlocks (docs/launch-status.md). */
export const STEPS = {
  "vercel-base":
    "Conferir na Vercel as variáveis básicas da plataforma (Supabase, endereços, CRON_SECRET, captcha) e fazer Redeploy.",
  cloudflare:
    "No Cloudflare: zona brotasites.com, bucket R2, namespace KV (id em wrangler.jsonc), EXPORT_SECRET no painel do Worker e os registros DNS proxied * e raiz (docs/owner-steps.md).",
  anthropic: "Criar a chave da Anthropic, com limite de gasto, e guardá-la só no Trigger.dev.",
  trigger:
    "Criar o projeto no Trigger.dev e colocar as variáveis de produção dos jobs; a publicação é pelo GitHub (Deploy jobs).",
  github:
    "Cadastrar no GitHub (ambiente production) os segredos e a variável de pnpm check:launch --target github, e rodar Deploy Worker e Deploy jobs em Actions.",
  "vercel-generation":
    "Colocar na Vercel as variáveis da geração (TRIGGER_SECRET_KEY, Cloudflare KV, NEXT_PUBLIC_PREVIEW_ORIGIN, EXPORT_SECRET) e fazer um Redeploy.",
  turnstile:
    "Ligar o Turnstile antes de aceitar clientes reais e tirar NEXT_PUBLIC_CAPTCHA_MODE=off.",
  payments:
    "Stripe: chaves de teste e webhook na Vercel, cartão e Pix no painel; depois a conta real, as chaves reais e STRIPE_LIVE=on (docs/owner-steps.md, passos (a) a (h)).",
  "client-domains":
    "Hospedagem dos domínios: os do plano (E51) e os conectados antes do E59 (Cloudflare for SaaS).",
  "managed-domains":
    "Domínios gerenciados (E51): conta no Cloudflare Registrar, dados do titular e, só no fim, DOMAINS_REGISTRAR_MODE=live (docs/owner-steps.md).",
};

/** The order of the steps that unlock generation (docs/launch-status.md). */
export const STEP_ORDER = [
  "vercel-base",
  "cloudflare",
  "anthropic",
  "trigger",
  "github",
  "vercel-generation",
  "turnstile",
  "payments",
  "client-domains",
  "managed-domains",
];

/**
 * What GitHub needs to publish the Worker and the jobs (E35, .github/workflows/deploy-*.yml).
 * The script never reads them (GitHub never shows a secret back): `--target github` only lists
 * them. All go in Settings > Environments > production.
 * @type {{ name: string, kind: "segredo" | "variável", workflow: string, what: string }[]}
 */
export const GITHUB_SETTINGS = [
  {
    name: "CLOUDFLARE_API_TOKEN",
    kind: "segredo",
    workflow: "Deploy Worker",
    what: 'Token do Cloudflare com o modelo "Edit Cloudflare Workers", restrito à conta e à zona brotasites.com.',
  },
  {
    name: "CLOUDFLARE_ACCOUNT_ID",
    kind: "segredo",
    workflow: "Deploy Worker",
    what: "O id da conta do Cloudflare (o mesmo de wrangler.jsonc; como segredo, some dos logs).",
  },
  {
    name: "TRIGGER_ACCESS_TOKEN",
    kind: "segredo",
    workflow: "Deploy jobs",
    what: 'Chave de API do ambiente Production do projeto no Trigger.dev, com o preset "Deploy only" (tr_prod_…).',
  },
  {
    name: "TRIGGER_PROJECT_REF",
    kind: "variável",
    workflow: "Deploy jobs",
    what: "O ref do projeto no Trigger.dev (proj_…), em Variables, não em Secrets.",
  },
];

/**
 * What the platform's generationReady() checks on Vercel (must equal GENERATION_VARIABLES in
 * apps/platform/src/lib/server/generation.ts; a test keeps them equal).
 */
export const GENERATION_ON_VERCEL = [
  "TRIGGER_SECRET_KEY",
  "CLOUDFLARE_ACCOUNT_ID",
  "CLOUDFLARE_KV_NAMESPACE_ID",
  "CLOUDFLARE_KV_API_TOKEN",
  "NEXT_PUBLIC_BASE_DOMAIN",
  "NEXT_PUBLIC_PREVIEW_ORIGIN",
];

const PLACEHOLDERS = [
  /localhost/i,
  /127\.0\.0\.1/,
  /change-?me/i,
  /^0+$/,
  /example\.(com|org)/i,
  /^your[-_ ]/i,
  /<[^>]+>/,
];

/** Whether a value is still an example from .env.example or the docs. */
export function isPlaceholder(value) {
  const text = String(value ?? "").trim();
  return text !== "" && PLACEHOLDERS.some((pattern) => pattern.test(text));
}

/**
 * Compares an environment with what a target needs. Never returns a secret's value: each
 * variable comes back as "presente", "faltando", "vazia", "exemplo" or "valor errado", or
 * "conferir" for one set by hand where this script cannot read it (never blocking).
 * @param {Target} target
 * @param {Record<string, string | undefined>} env
 */
export function checkTarget(target, env) {
  const rows = VARIABLES.filter((v) => v.target === target).map((v) => {
    const raw = env[v.name];
    let state = "presente";
    if (raw === undefined && v.manual) state = "conferir";
    else if (raw === undefined) state = "faltando";
    else if (raw.trim() === "") state = "vazia";
    else if (isPlaceholder(raw)) state = "exemplo";
    else if (v.mustBe && raw.trim() !== v.mustBe) state = "valor errado";
    return {
      name: v.name,
      need: v.need,
      secret: v.secret,
      state,
      step: v.step,
      expected: v.expected,
      manual: v.manual,
    };
  });
  // The captcha in production: a Turnstile key, or "off" until there is one.
  if (target === "vercel") {
    const key = rows.find((r) => r.name === "NEXT_PUBLIC_TURNSTILE_SITE_KEY");
    const mode = env.NEXT_PUBLIC_CAPTCHA_MODE?.trim();
    if (key && key.state !== "presente" && mode !== "off") key.need = "required";
    const modeRow = rows.find((r) => r.name === "NEXT_PUBLIC_CAPTCHA_MODE");
    // E44: "simulated" refuses every sign-in in production; "off" leaves nobody protected.
    if (modeRow && mode === "simulated") {
      modeRow.state = "valor errado";
      modeRow.need = "required";
      modeRow.warning =
        "simulated em produção recusa toda entrada e cadastro: apague a variável e faça um novo deploy.";
    }
    if (modeRow && mode === "off") {
      modeRow.warning =
        "A verificação está desligada: ninguém está protegido contra robôs. Apague a variável e faça um novo deploy.";
    }
    // Turnstile production site keys start with 0x; 1x, 2x and 3x are Cloudflare's test keys
    // (developers.cloudflare.com/turnstile/troubleshooting/testing). Never print the key.
    const siteKey = env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();
    if (key && siteKey && key.state === "presente") {
      if (/^[123]x/.test(siteKey)) {
        key.state = "valor errado";
        key.warning = "É uma chave de teste da Cloudflare: use a chave do widget de produção.";
      } else if (!/^0x[A-Za-z0-9_-]{10,}$/.test(siteKey)) {
        key.state = "valor errado";
        key.warning = "A chave do site não tem o formato esperado (começa com 0x).";
      }
    }
  }
  const blocking = rows.filter(
    (r) =>
      (r.need === "required" || r.need === "generation") &&
      r.state !== "presente" &&
      r.state !== "conferir",
  );
  return { target, rows, blocking, ok: blocking.length === 0 };
}

/** The owner's next action, in one sentence, from the first blocking variable's step. */
export function nextAction(results) {
  const steps = new Set(results.flatMap((r) => r.blocking.map((b) => b.step)));
  const first = STEP_ORDER.find((step) => steps.has(step));
  if (!first)
    return "Tudo o que é obrigatório está presente. Rode com --online para conferir os endereços.";
  return `Próxima ação: ${STEPS[first]}`;
}

/** Reads a dotenv file's text: KEY=value lines, # comments, optional quotes. */
export function parseEnv(text) {
  const env = {};
  for (const line of String(text).split(/\r?\n/)) {
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
    if (!match) continue;
    let value = match[2] ?? "";
    if (/^".*"$|^'.*'$/.test(value)) value = value.slice(1, -1);
    else value = value.replace(/\s+#.*$/, "");
    env[match[1]] = value;
  }
  return env;
}

/** The Worker's own settings, from wrangler.jsonc's text (comments allowed). */
export function workerEnvFromWrangler(text) {
  const json = String(text)
    .split("\n")
    .filter((line) => !/^\s*\/\//.test(line))
    .join("\n");
  const config = JSON.parse(json);
  const kv = (config.kv_namespaces ?? []).find((n) => n.binding === "HOSTING");
  return {
    BASE_DOMAIN: config.vars?.BASE_DOMAIN,
    PLATFORM_URL: config.vars?.PLATFORM_URL,
    KV_NAMESPACE_ID: kv?.id,
    ACCOUNT_ID: config.account_id,
    // Absent means wrangler's default (true when there are no routes): written out, always.
    WORKERS_DEV: config.workers_dev === undefined ? undefined : String(config.workers_dev),
    routes: Array.isArray(config.routes) ? config.routes.length : 0,
  };
}

/**
 * The network checks of --online, in Portuguese. `get(url)` is injected (fetch in the CLI, a
 * fake in the tests) and resolves to { status, location, body }.
 */
export async function onlineChecks({ platformUrl, adminHost, baseDomain }, get) {
  const checks = [];
  const run = async (label, url, test) => {
    try {
      const answer = await get(url);
      const [ok, detail] = test(answer);
      checks.push({ label, url, ok, detail });
    } catch (error) {
      checks.push({ label, url, ok: false, detail: `não respondeu (${error?.message ?? "erro"})` });
    }
  };
  await run("A plataforma responde", platformUrl, (a) => [a.status === 200, `status ${a.status}`]);
  if (adminHost) {
    await run(
      "O robots.txt da equipe é o do administrador",
      `https://${adminHost}/robots.txt`,
      (a) => [
        a.status === 200 && /Disallow:\s*\/\s*$/m.test(a.body ?? ""),
        a.status === 200 ? "bloqueia tudo" : `status ${a.status}`,
      ],
    );
  }
  await run("A prévia responde o 404 do Worker", `https://previa.${baseDomain}/`, (a) => [
    a.status === 404,
    `status ${a.status} (esperado 404 antes de existir uma prévia)`,
  ]);
  await run("A raiz dos sites leva à plataforma", `https://${baseDomain}/`, (a) => [
    a.status >= 300 && a.status < 400 && String(a.location ?? "").startsWith(platformUrl),
    a.location ? `redireciona para ${a.location}` : `status ${a.status}`,
  ]);
  await run(
    "Um subdomínio qualquer chega ao Worker",
    `https://teste-brotasites-check.${baseDomain}/`,
    (a) => [a.status === 404, `status ${a.status} (esperado 404 antes de existir o site)`],
  );
  return checks;
}

const PLAN_NAMES = { essencial: "Essencial", completo: "Completo", premium: "Premium" };

/**
 * Each plan's price and test price (E58), read from the text of apps/platform/src/config/pricing.ts
 * (this script runs without TypeScript). A test in requirements.test.mjs reads the real file, so
 * the reading breaks loudly if pricing.ts changes shape.
 */
export function testPrices(text) {
  const keys = Object.keys(PLAN_NAMES);
  const starts = keys.map((plan) => {
    const at = text.search(new RegExp(`\\b${plan}:\\s*\\{`));
    if (at < 0) throw new Error(`pricing.ts: plano ${plan} não encontrado`);
    return at;
  });
  return keys.map((plan, index) => {
    const block = text.slice(starts[index], starts[index + 1] ?? text.length);
    const price = block.match(/(?<![A-Za-z])price:\s*([\d.]+)/);
    const test = block.match(/\btestPrice:\s*(null|[\d.]+)/);
    if (!price || !test) throw new Error(`pricing.ts: preço do plano ${plan} não encontrado`);
    return {
      plan,
      price: Number(price[1]),
      testPrice: test[1] === "null" ? null : Number(test[1]),
    };
  });
}

const reais = (value) =>
  new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  })
    .format(value)
    .replace(/\s/g, " ");

/** The sentence check:launch prints while any plan has a test price, or null. */
export function testPriceWarning(list) {
  const set = list.filter((item) => item.testPrice !== null);
  if (set.length === 0) return null;
  const plans = set.map((item) => `${PLAN_NAMES[item.plan]} ${reais(item.testPrice)}`).join(", ");
  return `Atenção: preço de teste ativo (${plans}). Antes de clientes reais, ponha testPrice: null nos três planos em apps/platform/src/config/pricing.ts.`;
}

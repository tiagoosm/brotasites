import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  checkTarget,
  GENERATION_ON_VERCEL,
  GITHUB_SETTINGS,
  isPlaceholder,
  nextAction,
  onlineChecks,
  parseEnv,
  STEP_ORDER,
  STEPS,
  testPrices,
  testPriceWarning,
  VARIABLES,
  workerEnvFromWrangler,
} from "./requirements.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");

describe("what production needs (E34)", () => {
  it("lists AI_MODEL_<TASK> for every model task (E56, E57 PR 2)", () => {
    const source = readFileSync(join(root, "packages/ai/src/model.ts"), "utf8");
    const block = /MODEL_TASKS = \[([\s\S]*?)\]/.exec(source)?.[1] ?? "";
    const tasks = [...block.matchAll(/"([a-z_]+)"/g)].map((m) => m[1]);
    expect(tasks).toContain("logo_style");
    const listed = new Set(VARIABLES.map((v) => v.name));
    for (const task of tasks) expect(listed).toContain(`AI_MODEL_${task.toUpperCase()}`);
  });

  it("keeps the platform's generation list equal to generationReady()'s", () => {
    const source = readFileSync(join(root, "apps/platform/src/lib/server/generation.ts"), "utf8");
    const block = /GENERATION_VARIABLES = \[([\s\S]*?)\]/.exec(source)?.[1] ?? "";
    const names = [...block.matchAll(/"([A-Z0-9_]+)"/g)].map((m) => m[1]);
    expect(names.sort()).toEqual([...GENERATION_ON_VERCEL].sort());
  });

  it("covers every variable the platform, the jobs and the Worker read", () => {
    const listed = new Set(VARIABLES.map((v) => v.name));
    // Read in code but not production settings: tests, build tools, Next.js and Vercel's own.
    const notSettings = new Set([
      "NODE_ENV",
      "VERCEL_ENV",
      "PW_CHROMIUM",
      "BROTASITES_STRICT_HOSTS",
      "BROTASITES_STRICT_GENERATION",
      "BROTASITES_CONFIG",
      "BROTASITES_BASE",
      "BROTASITES_VITE_CACHE",
      "BROTASITES_LAB",
      "LOCAL_PREVIEWS_DIR",
      "LOCAL_PREVIEWS_PORT",
      "TRIGGER_PROJECT_REF",
      "SUPABASE_URL",
      "SITES",
      "HOSTING",
      "E2E_RUN",
      // Set by Next.js itself (instrumentation.ts runs only on the Node.js runtime).
      "NEXT_RUNTIME",
      // Retired in E56: read only to warn that REVIEW_POLICY now decides.
      "REVIEW_SKIP_HUMAN",
    ]);
    const read = new Set();
    const walk = (dir) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (["node_modules", ".next", "dist", "e2e", "test", ".turbo"].includes(entry.name))
          continue;
        const path = join(dir, entry.name);
        if (entry.isDirectory()) walk(path);
        else if (/\.(ts|tsx|mjs)$/.test(entry.name) && !/\.test\./.test(entry.name)) {
          const text = readFileSync(path, "utf8");
          for (const m of text.matchAll(/(?:process\.env|\benv)\.([A-Z][A-Z0-9_]{2,})/g))
            read.add(m[1]);
        }
      }
    };
    for (const dir of ["apps/platform/src", "apps/jobs/src", "apps/sites-worker/src", "packages"]) {
      walk(join(root, dir));
    }
    const unlisted = [...read].filter((name) => !listed.has(name) && !notSettings.has(name));
    expect(unlisted).toEqual([]);
  });

  it("names a step for every variable, in an order the owner can follow", () => {
    for (const v of VARIABLES) expect(STEPS[v.step], v.name).toBeTruthy();
    expect(new Set(STEP_ORDER)).toEqual(new Set(Object.keys(STEPS)));
  });

  it("spots example values", () => {
    for (const value of [
      "sites.localhost",
      "http://127.0.0.1:4500",
      "00000000000000000000000000000000",
      "change-me",
      "https://<project>.supabase.co",
    ]) {
      expect(isPlaceholder(value), value).toBe(true);
    }
    for (const value of ["brotasites.com", "https://previa.brotasites.com", "tr_prod_abc"]) {
      expect(isPlaceholder(value), value).toBe(false);
    }
  });

  it("lists what Vercel lacks today, never a value", () => {
    // As the owner reported on 2026-11-12: only the two addresses (and Supabase, working).
    const env = {
      NEXT_PUBLIC_PLATFORM_URL: "https://brotasites.com.br",
      NEXT_PUBLIC_ADMIN_HOST: "admin.brotasites.com.br",
      SUPABASE_SECRET_KEY: "sb_secret_this_must_never_print",
      NEXT_PUBLIC_PREVIEW_ORIGIN: "http://127.0.0.1:4500",
      TRIGGER_SECRET_KEY: "",
    };
    const result = checkTarget("vercel", env);
    expect(result.ok).toBe(false);
    const state = Object.fromEntries(result.rows.map((r) => [r.name, r.state]));
    expect(state.SUPABASE_SECRET_KEY).toBe("presente");
    expect(state.NEXT_PUBLIC_BASE_DOMAIN).toBe("faltando");
    expect(state.TRIGGER_SECRET_KEY).toBe("vazia");
    expect(state.NEXT_PUBLIC_PREVIEW_ORIGIN).toBe("exemplo");
    // Without Turnstile and without "off", the captcha key is required.
    expect(result.blocking.map((b) => b.name)).toContain("NEXT_PUBLIC_TURNSTILE_SITE_KEY");
    expect(JSON.stringify(result)).not.toContain("sb_secret_this_must_never_print");
    expect(nextAction([result])).toMatch(/^Próxima ação: Conferir na Vercel/);
  });

  it("accepts the captcha off until Turnstile, never simulated", () => {
    const off = checkTarget("vercel", { NEXT_PUBLIC_CAPTCHA_MODE: "off" });
    expect(off.blocking.map((b) => b.name)).not.toContain("NEXT_PUBLIC_TURNSTILE_SITE_KEY");
    const simulated = checkTarget("vercel", { NEXT_PUBLIC_CAPTCHA_MODE: "simulated" });
    expect(simulated.rows.find((r) => r.name === "NEXT_PUBLIC_CAPTCHA_MODE")?.state).toBe(
      "valor errado",
    );
  });

  it("warns about the bot check off, simulated or with a test key, never printing it (E44)", () => {
    const off = checkTarget("vercel", {
      NEXT_PUBLIC_CAPTCHA_MODE: "off",
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: "0x4AAAAAAAAbcdefghijklmn",
    });
    expect(off.rows.find((r) => r.name === "NEXT_PUBLIC_CAPTCHA_MODE")?.warning).toMatch(
      /ninguém está protegido/,
    );
    const simulated = checkTarget("vercel", { NEXT_PUBLIC_CAPTCHA_MODE: "simulated" });
    expect(simulated.blocking.map((b) => b.name)).toContain("NEXT_PUBLIC_CAPTCHA_MODE");
    const test = checkTarget("vercel", {
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: "1x00000000000000000000AA",
    });
    const key = test.rows.find((r) => r.name === "NEXT_PUBLIC_TURNSTILE_SITE_KEY");
    expect(key?.state).toBe("valor errado");
    expect(key?.warning).toMatch(/chave de teste/);
    expect(JSON.stringify(test)).not.toContain("1x00000000000000000000AA");
    const odd = checkTarget("vercel", { NEXT_PUBLIC_TURNSTILE_SITE_KEY: "minha-chave-123" });
    expect(odd.rows.find((r) => r.name === "NEXT_PUBLIC_TURNSTILE_SITE_KEY")?.state).toBe(
      "valor errado",
    );
    const good = checkTarget("vercel", {
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: "0x4AAAAAAAAbcdefghijklmn",
    });
    expect(good.rows.find((r) => r.name === "NEXT_PUBLIC_TURNSTILE_SITE_KEY")?.state).toBe(
      "presente",
    );
  });

  it("asks the jobs for the live AI", () => {
    const result = checkTarget("trigger", { AI_MODE: "simulated" });
    expect(result.rows.find((r) => r.name === "AI_MODE")?.state).toBe("valor errado");
  });

  it("accepts the Worker's real ids from wrangler.jsonc and still refuses a zero KV id", () => {
    const text = readFileSync(join(root, "apps/sites-worker/wrangler.jsonc"), "utf8");
    const wrangler = workerEnvFromWrangler(text);
    expect(wrangler.BASE_DOMAIN).toBe("brotasites.com");
    expect(wrangler.PLATFORM_URL).toBe("https://brotasites.com.br");
    // The sites domain, its bare name, and "*/*" for the clients' own domains (SaaS, on since
    // 2026-12-02).
    expect(wrangler.routes).toBe(3);
    const result = checkTarget("worker", wrangler);
    const state = Object.fromEntries(result.rows.map((r) => [r.name, r.state]));
    expect(state.KV_NAMESPACE_ID).toBe("presente");
    expect(state.ACCOUNT_ID).toBe("presente");
    expect(state.WORKERS_DEV).toBe("presente");
    // Set by hand in the Cloudflare dashboard: listed to check, never blocking.
    expect(state.EXPORT_SECRET).toBe("conferir");
    expect(result.ok).toBe(true);
    const zeros = workerEnvFromWrangler(
      text.replace(/"id": "[0-9a-f]{32}"/, '"id": "00000000000000000000000000000000"'),
    );
    const workersDev = checkTarget(
      "worker",
      workerEnvFromWrangler(text.replace('"workers_dev": false', '"workers_dev": true')),
    );
    expect(workersDev.rows.find((r) => r.name === "WORKERS_DEV")?.state).toBe("valor errado");
    expect(workersDev.ok).toBe(false);
    const refused = checkTarget("worker", zeros);
    expect(refused.rows.find((r) => r.name === "KV_NAMESPACE_ID")?.state).toBe("exemplo");
    expect(refused.ok).toBe(false);
  });

  it("lists what GitHub needs for the deploy workflows, and the workflows use exactly that", () => {
    expect(GITHUB_SETTINGS.map((s) => s.name)).toEqual([
      "CLOUDFLARE_API_TOKEN",
      "CLOUDFLARE_ACCOUNT_ID",
      "TRIGGER_ACCESS_TOKEN",
      "TRIGGER_PROJECT_REF",
    ]);
    const used = new Set();
    for (const file of ["deploy-worker.yml", "deploy-jobs.yml"]) {
      const yml = readFileSync(join(root, ".github/workflows", file), "utf8");
      for (const m of yml.matchAll(/\b(?:secrets|vars)\.([A-Z_]+)/g)) used.add(m[1]);
    }
    expect([...used].sort()).toEqual(GITHUB_SETTINGS.map((s) => s.name).sort());
    for (const s of GITHUB_SETTINGS) {
      const store = s.kind === "variável" ? "vars" : "secrets";
      const any = ["deploy-worker.yml", "deploy-jobs.yml"].some((f) =>
        readFileSync(join(root, ".github/workflows", f), "utf8").includes(`${store}.${s.name}`),
      );
      expect(any, s.name).toBe(true);
    }
  });

  it("keeps both deploy workflows main-only, confirmed and least-privileged", () => {
    for (const file of ["deploy-worker.yml", "deploy-jobs.yml"]) {
      const yml = readFileSync(join(root, ".github/workflows", file), "utf8");
      const on = yml.slice(yml.indexOf("\non:"), yml.indexOf("\npermissions:"));
      expect(on, file).toMatch(/workflow_dispatch:/);
      expect(on, file).not.toMatch(/\b(push|pull_request|pull_request_target|schedule):/);
      expect(yml, file).not.toMatch(/pull_request_target/);
      expect(yml, file).toMatch(/^permissions:\n {2}contents: read$/m);
      expect(yml, file).toMatch(/refs\/heads\/main/);
      expect(yml, file).toMatch(/publicar/);
      expect(yml, file).toMatch(/environment: production/);
      expect(yml, file).toMatch(/concurrency:/);
      expect(yml, file).toMatch(/timeout-minutes: \d+/);
      // The typed confirmation goes through env, never interpolated into a script.
      expect(yml, file).not.toMatch(/run:[^\n]*\$\{\{\s*(inputs|github\.event)/);
    }
  });

  it("deploys automatically only after a green CI of a push to main (E40)", () => {
    for (const file of ["deploy-worker.yml", "deploy-jobs.yml"]) {
      const yml = readFileSync(join(root, ".github/workflows", file), "utf8");
      expect(yml, file).toMatch(
        /workflow_run:\n {4}workflows: \[CI\]\n {4}types: \[completed\]\n {4}branches: \[main\]/,
      );
      expect(yml, file).toMatch(/"\$CONCLUSION" != "success"/);
      expect(yml, file).toMatch(/"\$EVENT" != "push"/);
      expect(yml, file).toMatch(/"\$BRANCH" != "main"/);
      expect(yml, file).toMatch(/"\$FROM_REPO" != "\$THIS_REPO"/);
      expect(yml, file).toMatch(/if: needs\.guard\.outputs\.deploy == 'true'/);
    }
    // Every push to main keeps its own CI run, so none skips its deploy.
    const ci = readFileSync(join(root, ".github/workflows/ci.yml"), "utf8");
    expect(ci).toMatch(/cancel-in-progress: \$\{\{ github\.event_name == 'pull_request' \}\}/);
  });

  it("reads dotenv files", () => {
    expect(parseEnv('# c\nA=1\nexport B="two words"\nC=three # note\nD=\n bad line\n')).toEqual({
      A: "1",
      B: "two words",
      C: "three",
      D: "",
    });
  });

  it("checks the addresses through an injected fetch, in Portuguese", async () => {
    const answers = {
      "https://brotasites.com.br": { status: 200 },
      "https://admin.brotasites.com.br/robots.txt": {
        status: 200,
        body: "User-agent: *\nDisallow: /\n",
      },
      "https://previa.brotasites.com/": { status: 404 },
      "https://brotasites.com/": { status: 308, location: "https://brotasites.com.br/" },
      "https://teste-brotasites-check.brotasites.com/": { status: 404 },
    };
    const checks = await onlineChecks(
      {
        platformUrl: "https://brotasites.com.br",
        adminHost: "admin.brotasites.com.br",
        baseDomain: "brotasites.com",
      },
      async (url) => answers[url],
    );
    expect(checks.every((c) => c.ok)).toBe(true);
    const down = await onlineChecks(
      { platformUrl: "https://brotasites.com.br", adminHost: "", baseDomain: "brotasites.com" },
      async () => {
        throw new Error("getaddrinfo ENOTFOUND");
      },
    );
    expect(down.every((c) => !c.ok)).toBe(true);
    expect(down[0]?.detail).toMatch(/não respondeu/);
  });
});

describe("the test price (E58)", () => {
  const fixture = `
  plans: {
    essencial: {
      name: "Essencial",
      price: 197,
      launchPrice: null,
      testPrice: 1, // TEMPORÁRIO (E58): preço de teste. Reverter para null.
    },
    completo: {
      name: "Completo",
      price: 297,
      launchPrice: null,
      testPrice: null,
    },
    premium: { name: "Premium", price: 497, launchPrice: 397, testPrice: 2.5 },
  },`;

  it("reads each plan's test price from pricing.ts without TypeScript", () => {
    expect(testPrices(fixture)).toEqual([
      { plan: "essencial", price: 197, testPrice: 1 },
      { plan: "completo", price: 297, testPrice: null },
      { plan: "premium", price: 497, testPrice: 2.5 },
    ]);
  });

  it("warns only while a plan has one, naming plan, price and how to revert", () => {
    const warning = testPriceWarning(testPrices(fixture));
    expect(warning).toContain("preço de teste ativo");
    expect(warning).toContain("Essencial R$ 1");
    expect(warning).toContain("Premium R$ 2,50");
    expect(warning).not.toContain("Completo");
    expect(warning).toContain("testPrice: null");
    expect(
      testPriceWarning(testPrices(fixture.replace(/testPrice: [\d.]+/g, "testPrice: null"))),
    ).toBe(null);
  });

  it("reads the real pricing.ts the same way the app does", () => {
    const text = readFileSync(join(root, "apps/platform/src/config/pricing.ts"), "utf8");
    const list = testPrices(text);
    expect(list.map((item) => item.plan)).toEqual(["essencial", "completo", "premium"]);
    expect(list.map((item) => item.price)).toEqual([197, 297, 497]);
    for (const item of list) expect(item.testPrice === null || item.testPrice > 0).toBe(true);
  });
});

import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";

const PORT = 4322;
const PORT_V12 = 4323;
const PORT_MATRIX = 4324;
const PORT_LAB = 4325;
const PORT_V13 = 4326;
const PORT_NAMES = 4327;
const fixtureConfig = fileURLToPath(new URL("./e2e/fixture/site-config.json", import.meta.url));
const fixtureV12 = fileURLToPath(new URL("./e2e/fixture-v12/site-config.json", import.meta.url));
const fixtureV13 = fileURLToPath(new URL("./e2e/fixture-v13/site-config.json", import.meta.url));
// One id per test run, shared by the servers through e2e/ready.mjs.
const E2E_RUN = process.env.E2E_RUN ?? `${Date.now()}-${process.pid}`;
process.env.E2E_RUN = E2E_RUN;

// Builds the fixture sites (every section on, placeholder photos), 1.1 and 1.2, and serves the
// static output of each.
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    trace: "retain-on-failure",
    // A Chromium installed elsewhere (a container with its own browsers), when given.
    launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
  },
  projects: [
    {
      name: "desktop",
      testIgnore: /(v12|v13|variants|blocks|header-name)\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "v12-desktop",
      testMatch: /v12\.spec\.ts/,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 900 },
        baseURL: `http://localhost:${PORT_V12}`,
      },
    },
    {
      name: "v12-mobile",
      testMatch: /v12\.spec\.ts/,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 360, height: 780 },
        isMobile: true,
        hasTouch: true,
        baseURL: `http://localhost:${PORT_V12}`,
      },
    },
    {
      name: "variants",
      testMatch: /variants\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], baseURL: `http://localhost:${PORT_MATRIX}` },
    },
    {
      name: "blocks-desktop",
      testMatch: /blocks\.spec\.ts/,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 900 },
        baseURL: `http://localhost:${PORT_LAB}`,
      },
    },
    {
      name: "blocks-320",
      testMatch: /blocks\.spec\.ts/,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 320, height: 780 },
        isMobile: true,
        hasTouch: true,
        baseURL: `http://localhost:${PORT_LAB}`,
      },
    },
    {
      name: "v13-desktop",
      testMatch: /v13\.spec\.ts/,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 900 },
        baseURL: `http://localhost:${PORT_V13}`,
      },
    },
    {
      name: "v13-320",
      testMatch: /v13\.spec\.ts/,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 320, height: 720 },
        isMobile: true,
        hasTouch: true,
        baseURL: `http://localhost:${PORT_V13}`,
      },
    },
    {
      // Sets its own phone widths (320, 360 and 390 px).
      name: "header-name",
      testMatch: /header-name\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], baseURL: `http://localhost:${PORT_NAMES}` },
    },
    {
      name: "mobile",
      testIgnore: /(v12|v13|variants|blocks|header-name)\.spec\.ts/,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 375, height: 812 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 2,
      },
    },
  ],
  // Astro builds of the same project must not run at the same time, so the first server builds
  // every site in turn and serves the 1.1 one; the others wait for their build to be marked
  // ready in this run and serve it. A plain static server (e2e/serve.mjs) replaces astro preview, which
  // allows one server per project and may move itself to the background.
  webServer: [
    {
      command: `pnpm exec astro build --outDir dist-e2e && BROTASITES_CONFIG=${fixtureV12} pnpm exec astro build --outDir dist-e2e-v12 && node e2e/ready.mjs mark dist-e2e-v12 && node e2e/build-matrix.mjs && node e2e/ready.mjs mark dist-e2e-matrix && node e2e/serve.mjs dist-e2e ${PORT}`,
      url: `http://localhost:${PORT}`,
      // The sites' domain the canonical address is checked against (E28: never written by hand).
      env: {
        BROTASITES_CONFIG: fixtureConfig,
        ASTRO_TELEMETRY_DISABLED: "1",
        E2E_RUN,
        BASE_DOMAIN: "brotasites.com",
      },
      reuseExistingServer: !process.env.CI,
      timeout: 360_000,
    },
    {
      command: `node e2e/ready.mjs wait dist-e2e-v12 && node e2e/serve.mjs dist-e2e-v12 ${PORT_V12}`,
      url: `http://localhost:${PORT_V12}`,
      env: { BROTASITES_CONFIG: fixtureV12, ASTRO_TELEMETRY_DISABLED: "1", E2E_RUN },
      reuseExistingServer: !process.env.CI,
      timeout: 360_000,
    },
    {
      command: `node e2e/ready.mjs wait dist-e2e-matrix && node e2e/serve.mjs dist-e2e-matrix ${PORT_MATRIX}`,
      url: `http://localhost:${PORT_MATRIX}/0/`,
      env: { ASTRO_TELEMETRY_DISABLED: "1", E2E_RUN },
      reuseExistingServer: !process.env.CI,
      timeout: 360_000,
    },
    {
      // Builds the Blocks Lab after the matrix (Astro builds of one project never overlap).
      command: `node e2e/ready.mjs wait dist-e2e-matrix && pnpm exec astro build --outDir dist-e2e-lab && node e2e/ready.mjs mark dist-e2e-lab && node e2e/serve.mjs dist-e2e-lab ${PORT_LAB}`,
      url: `http://localhost:${PORT_LAB}/blocos-lab/`,
      env: {
        BROTASITES_CONFIG: fixtureV12,
        BROTASITES_LAB: "1",
        ASTRO_TELEMETRY_DISABLED: "1",
        E2E_RUN,
      },
      reuseExistingServer: !process.env.CI,
      timeout: 420_000,
    },
    {
      // The 1.3 multipage fixture (E56 PR 5a), built after the Blocks Lab.
      command: `node e2e/ready.mjs wait dist-e2e-lab && pnpm exec astro build --outDir dist-e2e-v13 && node e2e/ready.mjs mark dist-e2e-v13 && node e2e/serve.mjs dist-e2e-v13 ${PORT_V13}`,
      url: `http://localhost:${PORT_V13}/`,
      env: { BROTASITES_CONFIG: fixtureV13, ASTRO_TELEMETRY_DISABLED: "1", E2E_RUN },
      reuseExistingServer: !process.env.CI,
      timeout: 480_000,
    },
    {
      // The sites of header-name.spec.ts, built after the 1.3 fixture.
      command: `node e2e/ready.mjs wait dist-e2e-v13 && node e2e/build-names.mjs && node e2e/serve.mjs dist-e2e-names ${PORT_NAMES}`,
      url: `http://localhost:${PORT_NAMES}/names.json`,
      env: { ASTRO_TELEMETRY_DISABLED: "1", E2E_RUN },
      reuseExistingServer: !process.env.CI,
      timeout: 600_000,
    },
  ],
});

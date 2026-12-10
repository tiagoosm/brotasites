import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// E56 PR 6b: a site whose identity carries a generated piece and the art director's layouts.
// The built page draws the piece (sanitized) and the chosen block arrangement.

const root = fileURLToPath(new URL("..", import.meta.url));
const fixture = join(root, "e2e/fixture-v12");
const fingerprint = "0a1b2c3d4e5f6a7b";

let html = "";
let dir = "";
let scratch = "";

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "brotasites-piece-"));
  const config = JSON.parse(readFileSync(join(fixture, "site-config.json"), "utf8"));
  config.design.identity.ornamentPiece = {
    fingerprint,
    motif: "espiral",
    viewBox: "0 0 100 100",
    parts: [
      { kind: "stroke", d: "M50 50C60 40 70 60 50 70C30 80 20 40 50 30", strokeWidth: 3 },
      { kind: "fill", d: "M45 45L55 45L55 55L45 55Z" },
    ],
  };
  config.design.identity.layouts = {
    servicos: { arrangement: "tabela", columns: 1, look: "plain" },
  };
  writeFileSync(join(dir, "site-config.json"), JSON.stringify(config));
  cpSync(join(fixture, "assets"), join(dir, "assets"), { recursive: true });
  mkdirSync(join(root, ".builds"), { recursive: true });
  scratch = mkdtempSync(join(root, ".builds", "piece-"));
  const astro = join(root, "node_modules/astro/bin/astro.mjs");
  const build = spawnSync(
    process.execPath,
    [astro, "build", "--root", root, "--outDir", join(dir, "dist")],
    {
      cwd: scratch,
      env: {
        ...process.env,
        BROTASITES_CONFIG: join(dir, "site-config.json"),
        ASTRO_TELEMETRY_DISABLED: "1",
      },
      encoding: "utf8",
    },
  );
  if (build.status !== 0) throw new Error(`${build.stdout}\n${build.stderr}`);
  html = readFileSync(join(dir, "dist/index.html"), "utf8");
}, 180_000);

afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
  if (scratch) rmSync(scratch, { recursive: true, force: true });
});

describe("a generated piece and the art director's layouts (E56 PR 6b)", () => {
  it("draws the piece as an inline SVG in place of the set's first ornament", () => {
    const svg = html.match(
      new RegExp(`<svg class="ornament ornament-ai-${fingerprint}[^"]*"[\\s\\S]*?</svg>`),
    )?.[0];
    expect(svg).toBeDefined();
    expect(svg).toContain('d="M50 50C60 40 70 60 50 70C30 80 20 40 50 30"');
    expect(svg).not.toMatch(/url\(|href|script|foreignObject/i);
  });

  it("draws the services as the chosen price table", () => {
    expect(html).toContain('class="b-prices"');
  });
});

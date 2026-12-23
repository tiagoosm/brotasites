// Builds the sites of e2e/header-name.spec.ts: a business without a logo in the engine's three
// directions (1.3), with a name of a few words, the
// same in capitals and one very long word, plus the
// same name in a 1.2 site and beside a logo without letters.
// Some take the unified footer, the others the first one.
// Output: dist-e2e-names/<id>/ (built with BROTASITES_BASE=/<id>/) and names.json.
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { variants } from "@brotasites/catalog";
import { drawDirections } from "@brotasites/engine";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "dist-e2e-names");
const work = join(out, ".work");

const WORDS = "Doce Lar Confeitaria";
const LONG_WORD = "Superpadariaconfeitariaartesanalbrasileiradobairrosantarita";

const { directions } = drawDirections(
  {
    name: WORDS,
    city: "Santa Rita do Sapucaí",
    category: "confeitaria",
    family: "food",
    feelings: ["acolhedor"],
    brandColors: [],
    hasLogo: false,
    photos: { strong: 1, total: 3 },
    round: 0,
  },
  variants,
);

const squareLogo = {
  facts: {
    background: { kind: "transparent" },
    content: { tone: "dark", color: "#111111" },
    aspect: 1,
    shape: "square",
    width: 256,
    height: 256,
    lowResolution: false,
  },
  header: {
    background: "#FFFFFF",
    text: "#111111",
    buttonBg: "#111111",
    buttonFg: "#FFFFFF",
    plate: null,
    source: "picked",
  },
  hasText: false,
};

const sites = [
  ...directions.flatMap(({ id, identity }) => [
    { id: `${id}-words`, fixture: "fixture-v13", name: WORDS, identity, footer: "unified" },
    { id: `${id}-caps`, fixture: "fixture-v13", name: WORDS.toUpperCase(), identity },
    { id: `${id}-long`, fixture: "fixture-v13", name: LONG_WORD, identity, footer: "unified" },
  ]),
  { id: "v12-words", fixture: "fixture-v12", name: WORDS, identity: directions[0].identity },
  { id: "logo-words", fixture: "fixture-v13", name: WORDS, logo: squareLogo },
];

rmSync(out, { recursive: true, force: true });
for (const { id, fixture, name, identity, logo, footer } of sites) {
  const fixtureDir = join(root, "e2e", fixture);
  const config = JSON.parse(readFileSync(join(fixtureDir, "site-config.json"), "utf8"));
  config.business.name = name;
  config.navigation.ctaLabel = "Chamar no WhatsApp";
  if (identity) config.design.identity = identity;
  if (footer) config.design.footer = footer;
  if (logo) config.brand.logo = logo;
  else config.brand.logoAsset = null;
  const siteDir = join(work, id);
  mkdirSync(siteDir, { recursive: true });
  cpSync(join(fixtureDir, "assets"), join(siteDir, "assets"), { recursive: true });
  writeFileSync(join(siteDir, "site-config.json"), JSON.stringify(config, null, 2));
  const build = spawnSync("pnpm", ["exec", "astro", "build", "--outDir", join(out, id)], {
    cwd: root,
    env: {
      ...process.env,
      BROTASITES_CONFIG: join(siteDir, "site-config.json"),
      BROTASITES_BASE: `/${id}/`,
      ASTRO_TELEMETRY_DISABLED: "1",
    },
    encoding: "utf8",
  });
  if (build.status !== 0)
    throw new Error(`Name build ${id} failed:\n${build.stdout}\n${build.stderr}`);
}
writeFileSync(join(out, "names.json"), JSON.stringify(sites.map(({ id }) => id)));
console.log(`Built ${sites.length} name sites into ${out}`);

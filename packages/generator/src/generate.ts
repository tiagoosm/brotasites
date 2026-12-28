import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { templatesRoot } from "@brotasites/templates";
import { checkImages } from "./images.js";
import { IMAGES_DIR, localizeRemoteImages, type RemoteImageOptions } from "./remote-images.js";
import { readSiteConfig } from "./validate.js";

const RESOLVED_CONFIG = ".brotasites-config.json";

export interface GenerateOptions extends RemoteImageOptions {
  /** Path to the site config JSON. Image paths inside it are relative to its folder. */
  configPath: string;
  /** Folder where the static site is written. */
  outDir: string;
  /** Path the site is served under, when not the root (e.g. "/exemplo-site"). */
  base?: string;
}

export type GenerateResult =
  | { success: true; outDir: string; warnings: string[] }
  | { success: false; errors: string[]; warnings: string[] };

function astroBin(): string {
  const require = createRequire(join(templatesRoot, "package.json"));
  const pkgPath = require.resolve("astro/package.json");
  const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as { bin: { astro: string } };
  return join(dirname(pkgPath), pkg.bin.astro);
}

/**
 * Runs `astro build` in a child process so each build gets its own config and environment.
 * With an outDir outside its working directory Astro writes its prerender build to
 * `<cwd>/.astro`, so each build runs from its own scratch directory inside the templates
 * package: two builds at the same time never share it, and the prerendered chunks still
 * resolve the templates' dependencies. Vite's cache lives there too: Vite empties a cache folder
 * left by another config, which broke a build running beside it (ENOTEMPTY). So does the cache of
 * optimized photos, since Astro writes it little by little and a build beside it could copy half a
 * photo; `imageCache` lets the builds of one site, which run one at a time, share theirs.
 */
export async function buildStaticSite(
  configPath: string,
  outDir: string,
  base?: string,
  imageCache?: string,
): Promise<{ ok: boolean; log: string }> {
  await mkdir(join(templatesRoot, ".builds"), { recursive: true });
  const scratch = await mkdtemp(join(templatesRoot, ".builds", "build-"));
  try {
    return await new Promise((resolvePromise) => {
      const args = [astroBin(), "build", "--root", templatesRoot, "--outDir", outDir];
      const child = spawn(process.execPath, args, {
        cwd: scratch,
        env: {
          ...process.env,
          BROTASITES_CONFIG: configPath,
          BROTASITES_BASE: base ?? "",
          BROTASITES_VITE_CACHE: join(scratch, ".vite"),
          BROTASITES_IMAGE_CACHE: imageCache ?? join(scratch, ".images"),
          ASTRO_TELEMETRY_DISABLED: "1",
        },
      });
      let log = "";
      child.stdout.on("data", (chunk) => {
        log += chunk;
      });
      child.stderr.on("data", (chunk) => {
        log += chunk;
      });
      child.on("error", (error) => resolvePromise({ ok: false, log: `${log}\n${error.message}` }));
      child.on("close", (code) => resolvePromise({ ok: code === 0, log }));
    });
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

/** Validates the config and builds the static site. */
export async function generateSite(options: GenerateOptions): Promise<GenerateResult> {
  const configPath = resolve(options.configPath);
  const outDir = resolve(options.outDir);

  const validation = await readSiteConfig(configPath);
  if (!validation.success) return { success: false, errors: validation.errors, warnings: [] };

  const baseDir = dirname(configPath);
  const remote = await localizeRemoteImages(validation.config, baseDir, options);
  const warnings = [...remote.warnings, ...(await checkImages(remote.config, baseDir))];

  // With downloaded photos, the build reads a copy of the config that points to them.
  const resolvedPath = join(baseDir, RESOLVED_CONFIG);
  const usesCopy = remote.downloaded > 0 || remote.warnings.length > 0;
  if (usesCopy) await writeFile(resolvedPath, JSON.stringify(remote.config, null, 2));
  try {
    const build = await buildStaticSite(usesCopy ? resolvedPath : configPath, outDir, options.base);
    if (!build.ok) {
      return {
        success: false,
        errors: ["Falha ao gerar o site. Detalhes técnicos abaixo.", build.log.trim()],
        warnings,
      };
    }
    return { success: true, outDir, warnings };
  } finally {
    if (usesCopy) {
      await rm(resolvedPath, { force: true });
      await rm(join(baseDir, IMAGES_DIR), { recursive: true, force: true });
    }
  }
}

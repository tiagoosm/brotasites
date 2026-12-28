import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { linksOf } from "@brotasites/freeform";
import { serveDir } from "@brotasites/reviewer";
import { chromium } from "@playwright/test";
import { type PreparedBusiness, prepare, prototypeBusinesses } from "./businesses.js";
import { writePage } from "./checks.js";
import { pictureOf } from "./current.js";
import type { PageResult, PrototypeRun, Subject } from "./prototype.js";

// Renders a finished run of the prototype again, from its answer, and takes the pictures
// (docs/freeform.md): pnpm --filter @brotasites/jobs freeform-render <run.json> <folder>
// No model is called.

const [source, target] = process.argv.slice(2);
if (!source || !target) {
  console.error("Usage: freeform-render <run.json> <folder>");
  process.exit(1);
}
async function copyOf(subject: Subject, imagesDir: string): Promise<PreparedBusiness> {
  await mkdir(imagesDir, { recursive: true });
  for (const [name, data] of Object.entries(subject.files)) {
    await writeFile(join(imagesDir, basename(name)), Buffer.from(data, "base64"));
  }
  // The links as today's code builds them, whatever the run was made with.
  return {
    ...subject,
    links: linksOf(subject.config),
    photos: new Map(subject.photos),
    images: [],
  };
}

const run = JSON.parse(await readFile(resolve(source), "utf8")) as PrototypeRun;
const root = resolve(target);
const browser = await chromium.launch(
  process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
);
try {
  for (const site of run.sites) {
    const business = prototypeBusinesses().find((item) => item.id === site.business);
    const { subject } = run;
    if (!business && !subject) continue;
    const pages: [name: string, result: PageResult | undefined, page?: string][] = [
      ...Object.entries(site.samples).map(([id, result]) => [`amostra-${id}`, result] as const),
      ["inicio", site.home],
      ["interna", site.inner, site.inner?.id],
    ].map((item) => [...item] as [string, PageResult | undefined, string?]);
    await Promise.all(
      pages.map(async ([name, result, page]) => {
        if (!result?.page) return;
        const folder = `${site.business}-${site.arm}`;
        const dir = join(root, folder, name);
        const prepared = business
          ? await prepare(business, join(dir, "images"))
          : await copyOf(subject as Subject, join(dir, "images"));
        await writePage(prepared, result.page, { dir, browser, ...(page ? { page } : {}) });
        const server = await serveDir(dir);
        try {
          await Promise.all(
            [390, 1280].map(async (width) => {
              const picture = await pictureOf(
                browser,
                `${server.url}${page ? `${page}/` : ""}`,
                width,
              );
              await writeFile(join(root, folder, `${name}-${width}.webp`), picture);
            }),
          );
        } finally {
          await server.close();
        }
      }),
    );
  }
  for (const site of run.current ?? []) {
    await mkdir(join(root, `${site.business}-atual`), { recursive: true });
    for (const { width, webp } of site.pictures) {
      const file = join(root, `${site.business}-atual`, `inicio-${width}.webp`);
      await writeFile(file, Buffer.from(webp, "base64"));
    }
  }
} finally {
  await browser.close();
}
console.log(`Ready in ${root}`);

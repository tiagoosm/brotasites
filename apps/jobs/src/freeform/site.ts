import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { ModelImage } from "@brotasites/ai";
import {
  type DrawnPage,
  escapeHtml,
  innerPageOf,
  isOrdered,
  linksOf,
  type Photo,
} from "@brotasites/freeform";
import { planPages, type SiteConfig13 } from "@brotasites/schema/v1.3";
import type { Browser } from "@playwright/test";
import sharp from "sharp";
import type { Workspace } from "../workspace.js";
import { attachments, logoNote, type Subject, small } from "./businesses.js";
import { writePage } from "./checks.js";

// The files of a drawn site (E64). The catalog's build runs underneath: its head (title,
// canonical, Open Graph, structured data), sitemap and favicon are right for every site already;
// the drawn body and stylesheet take the place of its own.

const WIDTHS = [480, 960, 1600] as const;

/**
 * The site's photos, once per job: the files in several widths, and what the model sees. A photo
 * standing up is made too, for the difficult data (businesses.ts, `stressed`).
 */
export async function prepareSubject(
  workspace: Workspace,
  config: SiteConfig13,
): Promise<Subject & { imagesDir: string }> {
  const imagesDir = join(workspace.dir, "drawn-images");
  await mkdir(imagesDir, { recursive: true });
  const photos = new Map<string, Photo>();
  const seen = new Map<string, ModelImage>();
  const used = JSON.stringify(config);
  for (const id of workspace.assets) {
    if (!used.includes(id)) continue;
    const data = await readFile(join(workspace.dir, "assets", `${id}.webp`));
    const { width = 0, height = 0 } = await sharp(data).metadata();
    const isLogo = id === config.brand.logoAsset;
    const at = photos.size + 1;
    const name = isLogo ? "logo" : `foto-${at}`;
    const widths = isLogo ? [] : WIDTHS.filter((item) => item < width);
    await writeFile(join(imagesDir, `${name}.webp`), data);
    for (const item of widths) {
      await sharp(data)
        .resize(item)
        .webp({ quality: 78 })
        .toFile(join(imagesDir, `${name}-${item}.webp`));
    }
    if (!isLogo) {
      await sharp(data)
        .resize(800, 1200, { fit: "cover" })
        .toFile(join(imagesDir, `${name}-em-pe.webp`));
    }
    const focus = workspace.photoFacts.get(id)?.frame?.focus;
    photos.set(id, {
      src: `/images/${name}.webp`,
      width,
      height,
      alt: "",
      ...(widths.length > 0
        ? {
            srcset: [
              ...widths.map((item) => `/images/${name}-${item}.webp ${item}w`),
              `/images/${name}.webp ${width}w`,
            ].join(", "),
          }
        : {}),
      ...(focus && !isLogo ? { focus } : {}),
    });
    seen.set(id, await small(data));
  }
  return {
    config,
    photos,
    links: linksOf(config),
    imagesDir,
    ...attachments(config, photos, seen, logoNote(workspace.logoFacts)),
  };
}

/** The same subject with other data (an edit, a text rewritten). */
export const withConfig = <S extends Subject>(subject: S, config: SiteConfig13): S => ({
  ...subject,
  config,
  links: linksOf(config),
});

/** The same subject served in a folder ("/<site>/<token>/"). */
function inBase(subject: Subject, base: string): Subject {
  if (base === "/") return subject;
  const move = (url: string) => `${base}${url.slice(1)}`;
  return {
    ...subject,
    links: linksOf(subject.config, base),
    photos: new Map(
      [...subject.photos].map(([id, photo]) => [
        id,
        {
          ...photo,
          src: move(photo.src),
          ...(photo.srcset
            ? { srcset: photo.srcset.replaceAll("/images/", `${base}images/`) }
            : {}),
        },
      ]),
    ),
  };
}

/** What a drawn page keeps of the catalog's head; its styles, fonts and scripts stay behind. */
export function headOf(html: string, base: string): { head: string; files: string[] } {
  const inside = /<head>([\s\S]*?)<\/head>/.exec(html)?.[1] ?? "";
  // Our own build wrote it: one tag after another, attributes in double quotes.
  const tags =
    inside.match(
      /<title>[^<]*<\/title>|<meta (?:name|property)="[^>]*>|<link rel="(?:canonical|icon)"[^>]*>|<script type="application\/ld\+json">[\s\S]*?<\/script>/g,
    ) ?? [];
  const files = [...inside.matchAll(/\/(_astro\/[^"]+?\.(?:jpg|png|webp))"/g)].map(
    (match) => match[1] as string,
  );
  const head = tags
    .filter((tag) => !tag.startsWith('<meta name="viewport"'))
    .map((tag) =>
      tag.startsWith('<link rel="icon"')
        ? `<link rel="icon" href="${escapeHtml(base)}favicon.svg" type="image/svg+xml">`
        : tag,
    )
    .join("\n");
  return { head, files };
}

export interface DrawnPages {
  home: DrawnPage;
  /** Inner pages by id. The ones that do not come are made of our own blocks. */
  inner: Partial<Record<string, DrawnPage>>;
}

export const innerIds = (config: SiteConfig13) =>
  planPages(config)
    .filter((page) => page.mode === "page" && page.id !== "inicio")
    .map((page) => page.id);

/** Writes the whole site to `outDir`. `under` is the catalog's build of the same config, at "/". */
export async function assemble(options: {
  subject: Subject & { imagesDir: string };
  pages: DrawnPages;
  under: string;
  outDir: string;
  base: string;
  /** Before the payment: the band, contact links that do not open, inner pages as a notice. */
  preview: boolean;
  browser: Browser;
}): Promise<void> {
  const { pages, under, outDir, base, preview, browser } = options;
  const subject = inBase(options.subject, base);
  await mkdir(outDir, { recursive: true });
  await cp(options.subject.imagesDir, join(outDir, "images"), {
    recursive: true,
    filter: (path) => !path.endsWith("-em-pe.webp"),
  });
  for (const file of ["favicon.svg", "sitemap.xml", "robots.txt"]) {
    await cp(join(under, file), join(outDir, file)).catch(() => undefined);
  }
  const write = async (page: DrawnPage, id?: string) => {
    const html = await readFile(join(under, id ?? "", "index.html"), "utf8");
    const { head, files } = headOf(html, base);
    for (const file of files) {
      await mkdir(dirname(join(outDir, file)), { recursive: true });
      await cp(join(under, file), join(outDir, file));
    }
    await writePage(subject, page, {
      dir: outDir,
      browser,
      base,
      head,
      preview,
      ...(id ? { page: id } : {}),
    });
  };
  await write(pages.home);
  for (const id of innerIds(subject.config)) {
    const drawn = preview ? undefined : pages.inner[id];
    await write(drawn ?? innerPageOf(pages.home, { ordered: isOrdered(id), soon: preview }), id);
  }
}

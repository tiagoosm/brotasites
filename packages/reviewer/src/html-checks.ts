import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { gzipSync } from "node:zlib";
import { isSafeHref } from "@brotasites/schema/v1.2";
import type { Finding } from "./findings.js";

// Checks on the built files, without a browser: every resource is local, there is no script
// but JSON-LD, no event handler, no inline style (the strict CSP would block it), every link
// is an allowed one, every anchor has its target, every image has alt text and exists, and the
// page stays within its weight budget (docs/security.md, docs/default-motion.md). Every page
// of a multipage site (1.3) is checked, and links between pages must reach a page and its anchor.

export const WEIGHT_BUDGET = {
  /** Everything the page loads: HTML, CSS, JS, fonts, images. */
  totalBytes: 1_500_000,
  /** The motion script, gzipped (docs/default-motion.md). */
  scriptGzipBytes: 8 * 1024,
  /** One image after the pipeline (2000 px WebP is far below this). */
  imageBytes: 600_000,
} as const;

interface Tag {
  name: string;
  attrs: Record<string, string>;
  /** Text up to the closing tag, for <script> and <style>. */
  body?: string;
}

const entities: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  "#39": "'",
  apos: "'",
};
const decode = (value: string) =>
  value.replace(/&(amp|lt|gt|quot|#39|apos);/g, (_, name) => entities[name] ?? "");

export function parseTags(html: string): Tag[] {
  const tags: Tag[] = [];
  const tagPattern = /<([a-zA-Z][\w-]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
  for (const match of html.matchAll(tagPattern)) {
    const name = (match[1] as string).toLowerCase();
    const attrs: Record<string, string> = {};
    for (const attr of (match[2] ?? "").matchAll(
      /([^\s=/"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g,
    )) {
      attrs[(attr[1] as string).toLowerCase()] = decode(attr[2] ?? attr[3] ?? attr[4] ?? "");
    }
    const tag: Tag = { name, attrs };
    if (name === "script" || name === "style") {
      const end = html.indexOf(`</${name}`, (match.index ?? 0) + match[0].length);
      tag.body = html.slice((match.index ?? 0) + match[0].length, end === -1 ? undefined : end);
    }
    tags.push(tag);
  }
  return tags;
}

const isExternal = (url: string) =>
  /^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(url) || /^(data|blob|javascript):/i.test(url);

function filesIn(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? filesIn(path) : [path];
  });
}

export interface StaticCheckOptions {
  /** The base path the site was built with ("/" or "/n/"). */
  base?: string;
}

export function checkBuild(distDir: string, options: StaticCheckOptions = {}): Finding[] {
  const root = resolve(distDir);
  const base = options.base ?? "/";
  const findings: Finding[] = [];
  const add = (finding: Omit<Finding, "where"> & { where?: Finding["where"] }) =>
    findings.push({ where: "page", ...finding });

  const homePath = join(root, "index.html");
  if (!existsSync(homePath)) {
    add({ check: "build", severity: "high", message: "O build não gerou o index.html." });
    return findings;
  }
  const localFile = (url: string) => {
    const path = url.split(/[?#]/)[0] as string;
    const inside = path.startsWith(base) ? path.slice(base.length) : path.replace(/^\//, "");
    return join(root, decodeURIComponent(inside));
  };
  // A page address ("/", "/sobre/") is served from its folder's index.html.
  const pageFile = (url: string) => {
    const file = localFile(url);
    return existsSync(file) && statSync(file).isDirectory() ? join(file, "index.html") : file;
  };
  const parsed = new Map<string, Tag[]>();
  const tagsOf = (file: string) => {
    let tags = parsed.get(file);
    if (!tags) {
      tags = parseTags(readFileSync(file, "utf8"));
      parsed.set(file, tags);
    }
    return tags;
  };
  const idsOf = (file: string) =>
    new Set(
      tagsOf(file)
        .map((tag) => tag.attrs.id)
        .filter(Boolean),
    );

  const files = filesIn(root);
  const cssFiles = files.filter((file) => file.endsWith(".css"));
  // Every page of the site (E56: a 1.3 site has one folder per page), the home page first.
  const pages = [
    homePath,
    ...files.filter((file) => file.endsWith(".html") && file !== homePath).sort(),
  ];

  // Fonts and images the CSS loads count in the weight of every page.
  let cssAssetBytes = 0;
  for (const file of cssFiles) {
    const css = readFileSync(file, "utf8");
    for (const match of css.matchAll(
      /url\(\s*(['"]?)([^'")]+)\1\s*\)|@import\s+(?:url\()?\s*['"]?([^'");\s]+)/g,
    )) {
      const url = (match[2] ?? match[3]) as string;
      if (isExternal(url) && !url.startsWith("data:image/svg+xml")) {
        add({
          check: "external-request",
          severity: "high",
          security: true,
          message: `O CSS ${relative(root, file)} carrega ${url.slice(0, 80)}.`,
        });
        continue;
      }
      if (match[2] === undefined || url.startsWith("data:")) continue;
      const target = url.startsWith("/") ? localFile(url) : resolve(file, "..", url);
      if (existsSync(target)) cssAssetBytes += statSync(target).size;
    }
  }

  for (const page of pages) {
    const label =
      page === homePath
        ? ""
        : ` (página /${relative(root, join(page, "..")).split(sep).join("/")}/)`;
    const pageAdd = (finding: Omit<Finding, "where">) =>
      add({ ...finding, message: `${finding.message}${label}` });
    const tags = tagsOf(page);
    const ids = idsOf(page);
    const resources: string[] = [];

    for (const tag of tags) {
      for (const [name, value] of Object.entries(tag.attrs)) {
        if (/^on[a-z]+$/.test(name)) {
          pageAdd({
            check: "event-handler",
            severity: "high",
            security: true,
            message: `Atributo ${name} em <${tag.name}>.`,
          });
        }
        if (name === "style") {
          pageAdd({
            check: "inline-style",
            severity: "medium",
            message: `Estilo inline em <${tag.name}>: a CSP do site bloqueia.`,
          });
        }
        if (/^\s*javascript:/i.test(value)) {
          pageAdd({
            check: "unsafe-link",
            severity: "high",
            security: true,
            message: `Endereço javascript: em <${tag.name}>.`,
          });
        }
      }
      if (["iframe", "object", "embed", "frame", "applet", "base", "form"].includes(tag.name)) {
        pageAdd({
          check: "forbidden-tag",
          severity: "high",
          security: true,
          message: `Elemento <${tag.name}> não é permitido.`,
        });
      }
      if (tag.name === "script") {
        if (tag.attrs.src) resources.push(tag.attrs.src);
        else if (tag.attrs.type !== "application/ld+json") {
          pageAdd({
            check: "inline-script",
            severity: "high",
            security: true,
            message: "Script inline na página.",
          });
        }
      }
      if (
        tag.name === "link" &&
        tag.attrs.href &&
        !/\b(canonical|alternate)\b/.test(tag.attrs.rel ?? "")
      ) {
        resources.push(tag.attrs.href);
      }
      if (["img", "source", "video", "audio", "track", "input"].includes(tag.name)) {
        if (tag.attrs.src) resources.push(tag.attrs.src);
        if (tag.attrs.poster) resources.push(tag.attrs.poster);
        for (const candidate of (tag.attrs.srcset ?? "").split(",")) {
          const url = candidate.trim().split(/\s+/)[0];
          if (url) resources.push(url);
        }
      }
      if (tag.name === "img" && !("alt" in tag.attrs)) {
        pageAdd({
          check: "image-alt",
          severity: "medium",
          message: `Imagem sem texto alternativo: ${tag.attrs.src ?? ""}.`,
        });
      }
      if (tag.name === "a" && "href" in tag.attrs) {
        const href = tag.attrs.href as string;
        if (href.startsWith("#")) {
          if (href.length > 1 && !ids.has(href.slice(1))) {
            pageAdd({
              check: "broken-anchor",
              severity: "medium",
              message: `O link ${href} não leva a nenhuma seção.`,
            });
          }
        } else if (href.startsWith("/")) {
          const target = pageFile(href);
          const hash = href.split("#")[1];
          if (!target.startsWith(root + sep) || !existsSync(target)) {
            pageAdd({
              check: "broken-link",
              severity: "medium",
              message: `O link ${href} não existe no site.`,
            });
          } else if (hash && target.endsWith(".html") && !idsOf(target).has(hash)) {
            pageAdd({
              check: "broken-anchor",
              severity: "medium",
              message: `O link ${href} não leva a nenhuma seção.`,
            });
          }
        } else if (!isSafeHref(href)) {
          pageAdd({
            check: "unsafe-link",
            severity: "high",
            security: true,
            message: `Link não permitido: ${href}.`,
          });
        }
      }
    }

    let total = statSync(page).size + cssAssetBytes;
    let scriptGzip = 0;
    for (const url of new Set(resources)) {
      if (isExternal(url)) {
        pageAdd({
          check: "external-request",
          severity: "high",
          security: true,
          message: `A página carrega ${url.slice(0, 80)} de fora.`,
        });
        continue;
      }
      const file = localFile(url);
      if (!file.startsWith(root + sep) || !existsSync(file)) {
        pageAdd({
          check: "broken-resource",
          severity: "high",
          message: `Arquivo não encontrado: ${url}.`,
        });
        continue;
      }
      const size = statSync(file).size;
      total += size;
      if (file.endsWith(".js")) scriptGzip += gzipSync(readFileSync(file)).length;
      if (/\.(webp|jpe?g|png|avif)$/i.test(file) && size > WEIGHT_BUDGET.imageBytes) {
        pageAdd({
          check: "heavy-image",
          severity: "low",
          message: `A imagem ${url} tem ${Math.round(size / 1000)} KB.`,
        });
      }
    }
    if (total > WEIGHT_BUDGET.totalBytes) {
      pageAdd({
        check: "page-weight",
        severity: "medium",
        message: `A página pesa ${Math.round(total / 1000)} KB (limite ${WEIGHT_BUDGET.totalBytes / 1000} KB).`,
      });
    }
    if (scriptGzip > WEIGHT_BUDGET.scriptGzipBytes) {
      pageAdd({
        check: "script-weight",
        severity: "medium",
        message: `O JavaScript tem ${(scriptGzip / 1024).toFixed(1)} KB comprimido (limite 8 KB).`,
      });
    }
  }
  return findings;
}

/** A built page: its address relative to the base ("" for the home, "sobre/") and its file. */
export interface SitePage {
  path: string;
  file: string;
}

/**
 * The pages of a built site, the home page first: index.html and every folder with its own
 * index.html (E56: a 1.3 site has one folder per page). Assets folders have none.
 */
export function sitePages(distDir: string): SitePage[] {
  const root = resolve(distDir);
  const home = join(root, "index.html");
  const pages: SitePage[] = existsSync(home) ? [{ path: "", file: home }] : [];
  for (const file of filesIn(root)
    .filter((f) => f.endsWith(`${sep}index.html`))
    .sort()) {
    if (file === home) continue;
    pages.push({ path: `${relative(root, join(file, "..")).split(sep).join("/")}/`, file });
  }
  return pages;
}

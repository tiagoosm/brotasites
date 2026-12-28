import { type DefaultTreeAdapterTypes, parseFragment } from "parse5";
import { type Content, isPhoto, type Photo, type Value } from "./content.js";
import { holds, motionFor, namesOf, STEPS, splitText, TEXTS } from "./motion.js";
import type { Problem } from "./problems.js";

// The HTML filter and the slots (E64, docs/freeform.md). parse5 reads what the model wrote; a new
// page is written from it with only the elements and attributes listed here. Every word a visitor
// reads comes from the site's data through a slot, so "Meu site" keeps editing it.

export const MAX_HTML_BYTES = 80_000;
/** Elements on a filled page. */
export const MAX_NODES = 4000;

const list = (text: string) => new Set(text.trim().split(/\s+/));

const ELEMENTS = list(`
  header nav main section article aside footer div span h1 h2 h3 h4 p ul ol li dl dt dd a img
  figure figcaption strong em b i small br hr details summary table thead tbody tr th td address
  time
`);
const SVG_ELEMENTS = list(`
  svg g path circle ellipse rect line polyline polygon defs linearGradient radialGradient stop
  clipPath mask pattern
`);
const VOID = list("img br hr");
const SHARED = list("class id role aria-hidden aria-labelledby aria-current");
const ROLES = list("list listitem presentation none group img");
const OWN: Record<string, Set<string>> = {
  a: list("href"),
  details: list("open name"),
  ol: list("start reversed"),
  th: list("scope colspan rowspan"),
  td: list("colspan rowspan"),
};
const SVG_ATTRIBUTES = list(`
  viewBox width height x y x1 y1 x2 y2 cx cy r rx ry d points fill stroke stroke-width
  stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset stroke-miterlimit fill-rule
  clip-rule opacity fill-opacity stroke-opacity transform offset stop-color stop-opacity
  gradientUnits gradientTransform spreadMethod fx fy patternUnits patternContentUnits
  patternTransform clipPathUnits maskUnits maskContentUnits preserveAspectRatio vector-effect
  pathLength clip-path mask
`);
const SVG_PAINT = list("fill stroke stop-color clip-path mask");
const SLOTS = list("text each if unless photo link label max motion");

type Node = DefaultTreeAdapterTypes.ChildNode;
type Element = DefaultTreeAdapterTypes.Element;

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const HTML_NAMESPACE = "http://www.w3.org/1999/xhtml";

export const escapeHtml = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

/** Real addresses, built by us from the client's data. */
export type Links = Readonly<Record<string, string>>;

export interface FillOptions {
  content: Content;
  /** What `linksOf` builds: "whatsapp", "phone", "map", "home", "page:<id>" and the rest. */
  links: Links;
  /** Links that show and do not open (the preview before the payment). */
  disabled?: ReadonlySet<string>;
  /** The home page's address, on an inner page: a section that is not here is there. */
  homeUrl?: string;
}

export interface Filled {
  html: string;
  problems: Problem[];
  /** The slots that showed something, without indexes ("services", "business.name"). */
  used: Set<string>;
  /** Links on the page, by name. */
  linked: Set<string>;
  photos: Photo[];
}

const UNKNOWN = Symbol("unknown");
type Scope = Readonly<Record<string, Value>>;

/** Where on the page an element is, for the movement it gets (motion.ts). */
interface Around {
  svg: boolean;
  main: boolean;
  first: boolean;
  moving: boolean;
  drawn: boolean;
  /** Which section of the page it is in, from 1; 0 outside. */
  section: number;
  /** Its place in a repeated list with no other list inside. */
  item?: number;
}

const repeats = (node: Node): boolean =>
  "tagName" in node &&
  (node.attrs.some(({ name }) => name === "data-each") || node.childNodes.some(repeats));

const SHAPES = list("path line polyline polygon circle ellipse rect");

function read(path: string, scope: Scope): Value | typeof UNKNOWN {
  let value: Value | undefined = scope as Value;
  for (const key of path.split(".")) {
    if (Array.isArray(value)) {
      // A position past the end is content the client does not have, not a mistake.
      if (!/^\d{1,2}$/.test(key)) return UNKNOWN;
      value = value[Number(key)] ?? null;
      continue;
    }
    if (value === null) return null;
    if (typeof value !== "object" || !Object.hasOwn(value, key)) return UNKNOWN;
    value = (value as Record<string, Value>)[key];
  }
  return value ?? null;
}

const present = (value: Value) =>
  Array.isArray(value) ? value.length > 0 : typeof value === "string" ? value !== "" : !!value;

/**
 * Fills the page twice: only when it is whole is it known which sections it has, and a link to
 * one that left with its data must leave too.
 */
export function fillHtml(source: string, options: FillOptions): Filled {
  const first = fill(source, options);
  return first.anchors.every((id) => first.ids.has(id)) ? first : fill(source, options, first.ids);
}

function fill(
  source: string,
  options: FillOptions,
  sections?: ReadonlySet<string>,
): Filled & { ids: Set<string>; anchors: string[] } {
  const problems: Problem[] = [];
  const used = new Set<string>();
  const linked = new Set<string>();
  const photos: Photo[] = [];
  const ids = new Set<string>();
  const anchors: string[] = [];
  let nodes = 0;
  let headings = 0;
  let count = 0;
  const report = (kind: Problem["kind"], detail: string) => {
    if (!problems.some((item) => item.kind === kind && item.detail === detail)) {
      problems.push({ kind, detail });
    }
  };
  const done = (html: string) => ({ html, problems, used, linked, photos, ids, anchors });
  if (Buffer.byteLength(source) > MAX_HTML_BYTES) {
    report("size", `HTML over ${MAX_HTML_BYTES} bytes`);
    return done("");
  }

  const slot = (path: string, scope: Scope): Value => {
    const value = read(path, scope);
    if (value === UNKNOWN) {
      // A short list the client has since taken out of the site.
      if (/^more\.[a-z-]+(\.|$)/.test(path)) return null;
      report("slot", `"${path}" does not exist in the content`);
      return null;
    }
    return value;
  };
  // What came from the client, and the lists tried, so far: a section whose lists all came out
  // empty leaves with its title.
  let facts = 0;
  let lists = 0;
  const markUsed = (path: string) => {
    if (!path.startsWith("text.")) facts++;
    used.add(path);
  };

  const children = (parent: { childNodes: Node[] }, scope: Scope, around: Around): string =>
    parent.childNodes.map((node) => write(node, scope, around)).join("");

  const write = (node: Node, scope: Scope, around: Around): string => {
    if (node.nodeName === "#text") {
      const text = (node as DefaultTreeAdapterTypes.TextNode).value;
      if (!text.trim()) return text ? " " : "";
      report("loose-text", `Text outside a slot: "${text.trim().slice(0, 60)}"`);
      return "";
    }
    if (!("tagName" in node)) return "";
    const element = node as Element;
    const tag = element.tagName;
    const svg = element.namespaceURI === SVG_NAMESPACE;
    if (
      !(svg ? SVG_ELEMENTS : ELEMENTS).has(tag) ||
      (!svg && element.namespaceURI !== HTML_NAMESPACE) ||
      (svg && !around.svg && tag !== "svg")
    ) {
      report("html", `<${tag}> not allowed`);
      return "";
    }
    const slots: Record<string, string> = {};
    for (const { name, value } of element.attrs) {
      if (name.startsWith("data-")) slots[name.slice(5)] = value.trim();
    }
    for (const name of Object.keys(slots)) {
      if (!SLOTS.has(name)) report("slot", `data-${name} is not a slot`);
    }
    if (slots.each === undefined) return one(element, tag, svg, slots, scope, around);
    lists++;
    const value = slot(slots.each, scope);
    if (!Array.isArray(value)) {
      if (value !== null) report("slot", `data-each="${slots.each}" is not a list`);
      return "";
    }
    if (value.length > 0) markUsed(slots.each);
    const max = Number(slots.max);
    const shown = Number.isInteger(max) && max > 0 ? value.slice(0, max) : value;
    const last = !element.childNodes.some(repeats);
    return shown
      .map((item, at) =>
        one(element, tag, svg, slots, { ...scope, item }, last ? { ...around, item: at } : around),
      )
      .join("");
  };

  const one = (
    element: Element,
    tag: string,
    svg: boolean,
    slots: Record<string, string>,
    scope: Scope,
    around: Around,
  ): string => {
    if (slots.if !== undefined && !present(slot(slots.if, scope))) return "";
    if (slots.unless !== undefined && present(slot(slots.unless, scope))) return "";
    if (++nodes > MAX_NODES) {
      report("size", `More than ${MAX_NODES} elements on the page`);
      return "";
    }
    let inner: string;
    let extra = "";
    let moved: string | undefined;
    const { item, ...where } = around;
    const main = around.main || tag === "main";
    const first =
      around.first ||
      element.attrs.some(({ name, value }) => name === "id" && value === "abertura");
    const section = around.main && !around.section && tag === "section" ? ++count : around.section;
    const motion = svg && tag !== "svg" ? [] : namesOf(slots.motion);
    if (!holds(motion) && !svg) {
      const place = { tag, main, first, item: item !== undefined, inside: around.moving, section };
      motion.unshift(...(motionFor(place) ?? "").split(" ").filter(Boolean));
    }
    const drop = (name: string, instead?: string) => {
      const at = motion.indexOf(name);
      if (at >= 0) motion.splice(at, 1, ...(instead ? [instead] : []));
    };
    if (tag !== "div") drop("marquee");
    const inside: Around = {
      svg,
      main,
      first,
      moving: where.moving || holds(motion),
      section,
      drawn: where.drawn || motion.includes("draw"),
    };
    if (tag === "img") {
      const value = slots.photo === undefined ? null : slot(slots.photo, scope);
      if (slots.photo === undefined) report("slot", "<img> without data-photo");
      if (!isPhoto(value)) return "";
      markUsed(slots.photo as string);
      let at = photos.findIndex((photo) => photo.src === value.src);
      if (at < 0) at = photos.push(value) - 1;
      // The first photo is usually the biggest thing on the first screen: it loads right away.
      extra = ` src="${escapeHtml(value.src)}" width="${value.width}" height="${value.height}" alt="${escapeHtml(value.alt)}" data-focus="${at}"${at === 0 ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async"${value.srcset ? ` srcset="${escapeHtml(value.srcset)}" sizes="${at === 0 ? "100vw" : "auto, 100vw"}"` : ""}`;
      inner = "";
    } else if (slots.text !== undefined) {
      const value = slot(slots.text, scope);
      if (typeof value !== "string") {
        if (value !== null) report("slot", `data-text="${slots.text}" is not a text`);
        return "";
      }
      if (value === "") return "";
      markUsed(slots.text);
      inner = escapeHtml(value);
      const name = TEXTS.find((item) => motion.includes(item));
      if (name) {
        const cut = splitText(inner, name, tag) ?? splitText(inner, "words", tag);
        for (const item of TEXTS) drop(item);
        if (!cut) motion.unshift("rise");
        else {
          motion.unshift(cut.label ? "letters" : name === "letters" ? "words" : name);
          inner = cut.html;
          if (cut.label && slots.label === undefined) extra += ` aria-label="${cut.label}"`;
        }
      }
      if (motion.includes("underline")) inner = `<span class="bs-u">${inner}</span>`;
    } else {
      const before = { facts, lists };
      for (const item of TEXTS) drop(item, "rise");
      inner = children(element, scope, inside);
      if (motion.includes("marquee")) {
        // Twice, so the ribbon never ends; the copy is there for the eyes only.
        const run = inner.replace(/ id="[^"]*"/g, "");
        inner = `<div class="bs-run">${inner}</div><div class="bs-run" aria-hidden="true" inert>${run}</div>`;
      }
      if (tag === "section" && lists > before.lists && facts === before.facts) return "";
    }

    if (tag === "a") {
      const href = element.attrs.find((attr) => attr.name === "href")?.value;
      if (slots.link !== undefined) {
        const name = slots.link.replace("{item.id}", () => {
          const id = read("item.id", scope);
          return typeof id === "string" ? id : "";
        });
        const target = Object.hasOwn(options.links, name) ? options.links[name] : undefined;
        if (!target) {
          if (!KNOWN_LINKS.has(name) && !name.startsWith("page:")) {
            report("slot", `data-link="${name}" does not exist`);
          }
          return "";
        }
        linked.add(name);
        let href = target;
        if (name === "whatsapp:item") {
          const about = read("item.name", scope);
          if (typeof about !== "string" || !about) return "";
          href += encodeURIComponent(about);
          // Twenty buttons that say "Pedir" need to say what, to who only hears them.
          if (slots.label === undefined && slots.text !== undefined) {
            extra += ` aria-label="${inner}: ${escapeHtml(about)}"`;
          }
        }
        extra += options.disabled?.has(name)
          ? ' role="link" aria-disabled="true"'
          : ` href="${escapeHtml(href)}"${target.startsWith("https:") ? ' rel="noopener"' : ""}`;
      } else if (!href || !/^#[A-Za-z][\w-]*$/.test(href)) {
        report("html", '<a> needs data-link or href="#section"');
        return "";
      } else {
        const id = href.slice(1);
        anchors.push(id);
        if (sections && !sections.has(id)) {
          if (!options.homeUrl) return "";
          moved = `${options.homeUrl}${href}`;
        }
      }
    }
    if (motion.length > 0) {
      extra += ` data-motion="${motion.join(" ")}"`;
      if (item !== undefined) extra += ` data-step="${item % STEPS}"`;
    }
    if (svg && around.drawn && SHAPES.has(tag)) extra += ' pathLength="1"';
    // Found again in the browser to make a long word fit (docs/freeform.md, "Long words").
    if (/^h[1-4]$/.test(tag)) extra += ` data-fit="${headings++}"`;
    if (slots.label !== undefined) {
      const value = slot(slots.label, scope);
      if (typeof value === "string" && value) extra += ` aria-label="${escapeHtml(value)}"`;
    }
    const attributes = element.attrs
      .filter(({ name }) => !name.startsWith("data-"))
      .map(({ name, value }) => {
        if (name === "id") ids.add(value);
        if (name === "href" && moved) return ` href="${escapeHtml(moved)}"`;
        if (name === "pathLength" && around.drawn) return "";
        // A role of its own would come twice on a link that does not open.
        if (name === "role" && extra.includes(" role=")) return "";
        return attribute(tag, svg, name, value);
      })
      .join("");
    // A drawing says nothing to a screen reader: its meaning is always in a text slot.
    if (tag === "svg" && !/ aria-hidden=/.test(attributes)) extra += ' aria-hidden="true"';
    return VOID.has(tag)
      ? `<${tag}${attributes}${extra}>`
      : `<${tag}${attributes}${extra}>${inner}</${tag}>`;
  };

  const attribute = (tag: string, svg: boolean, name: string, value: string): string => {
    const allowed =
      SHARED.has(name) || (svg ? SVG_ATTRIBUTES.has(name) : OWN[tag]?.has(name) === true);
    if (!allowed) {
      report("html", `${name} on <${tag}> not allowed`);
      return "";
    }
    if (name === "href" && !value.startsWith("#")) return "";
    if (name === "role" && !ROLES.has(value)) return "";
    if (svg && SVG_PAINT.has(name)) {
      const paint = value.trim();
      const variable = /^var\(--[a-z0-9-]+\)$/.test(paint);
      const local = /^url\(#[A-Za-z][\w-]*\)$/.test(paint);
      if (!["none", "currentColor"].includes(paint) && !variable && !local) {
        report("literal-color", `${name}="${paint.slice(0, 30)}": use currentColor or a variable`);
        return "";
      }
    } else if (svg && /url\s*\(|\\/i.test(value)) {
      report("html", `${name} on <${tag}> not allowed`);
      return "";
    }
    return ` ${name}="${escapeHtml(value)}"`;
  };

  return done(
    children(parseFragment(source), options.content, {
      svg: false,
      main: false,
      first: false,
      moving: false,
      drawn: false,
      section: 0,
    }),
  );
}

const KNOWN_LINKS = list("whatsapp whatsapp:item phone email instagram facebook map home");

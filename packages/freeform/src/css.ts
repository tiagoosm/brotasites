import postcss, { type AtRule, type Container, type Declaration, type Rule } from "postcss";
import type { Problem } from "./problems.js";

// The CSS filter (E64, docs/freeform.md). postcss reads the model's CSS; only what is on these
// lists is written back. Nothing here can load a file, run code, hide our base or carry text.

export const MAX_CSS_BYTES = 80_000;

const list = (text: string) => new Set(text.trim().split(/\s+/));

const PROPERTIES = list(`
  accent-color align-content align-items align-self animation animation-delay animation-direction
  animation-duration animation-fill-mode animation-iteration-count animation-name
  animation-play-state animation-range animation-range-end animation-range-start
  animation-timeline animation-timing-function aspect-ratio backdrop-filter backface-visibility
  background background-attachment background-blend-mode background-clip background-color
  background-image background-origin background-position background-position-x
  background-position-y background-repeat background-size block-size border border-block
  border-block-color border-block-end border-block-start border-block-style border-block-width
  border-bottom border-bottom-color border-bottom-left-radius border-bottom-right-radius
  border-bottom-style border-bottom-width border-collapse border-color border-end-end-radius
  border-end-start-radius border-inline border-inline-color border-inline-end border-inline-start
  border-inline-style border-inline-width border-left border-left-color border-left-style
  border-left-width border-radius border-right border-right-color border-right-style
  border-right-width border-spacing border-start-end-radius border-start-start-radius
  border-style border-top border-top-color border-top-left-radius border-top-right-radius
  border-top-style border-top-width border-width bottom box-decoration-break box-shadow
  break-after break-before break-inside caption-side clip-path color column-count column-fill
  column-gap column-rule column-rule-color column-rule-style column-rule-width column-span
  column-width columns contain container container-name container-type content content-visibility
  counter-increment counter-reset counter-set cursor direction display fill fill-opacity
  fill-rule filter flex flex-basis flex-direction flex-flow flex-grow flex-shrink flex-wrap float
  clear font font-feature-settings font-family font-kerning font-optical-sizing font-size
  font-stretch font-style font-synthesis font-variant font-variant-caps font-variant-ligatures
  font-variant-numeric font-variation-settings font-weight gap grid grid-area grid-auto-columns
  grid-auto-flow grid-auto-rows grid-column grid-column-end grid-column-start grid-row
  grid-row-end grid-row-start grid-template grid-template-areas grid-template-columns
  grid-template-rows height hyphens inline-size inset inset-block inset-block-end
  inset-block-start inset-inline inset-inline-end inset-inline-start isolation justify-content
  justify-items justify-self left letter-spacing line-break line-height list-style
  list-style-position list-style-type margin margin-block margin-block-end margin-block-start
  margin-bottom margin-inline margin-inline-end margin-inline-start margin-left margin-right
  margin-top mask mask-image mask-position mask-repeat mask-size max-block-size max-height
  max-inline-size max-width min-block-size min-height min-inline-size min-width mix-blend-mode
  object-fit object-position opacity order orphans outline outline-color outline-offset
  outline-style outline-width overflow overflow-clip-margin overflow-wrap overflow-x overflow-y
  overscroll-behavior overscroll-behavior-x padding padding-block padding-block-end
  padding-block-start padding-bottom padding-inline padding-inline-end padding-inline-start
  padding-left padding-right padding-top paint-order perspective perspective-origin place-content
  place-items place-self position right rotate row-gap scale scroll-behavior scroll-margin
  scroll-margin-top scroll-padding scroll-padding-inline scroll-snap-align scroll-snap-stop
  scroll-snap-type scrollbar-color scrollbar-width shape-margin shape-outside stroke
  stroke-dasharray stroke-dashoffset stroke-linecap stroke-linejoin stroke-opacity stroke-width
  tab-size table-layout text-align text-align-last text-decoration text-decoration-color
  text-decoration-line text-decoration-skip-ink text-decoration-style text-decoration-thickness
  text-indent text-orientation text-overflow text-shadow text-transform text-underline-offset
  text-wrap text-wrap-style top transform transform-origin transform-style transition
  transition-delay transition-duration transition-property transition-timing-function translate
  unicode-bidi vertical-align view-timeline view-timeline-axis view-timeline-inset
  view-timeline-name visibility white-space widows width will-change word-break
  word-spacing writing-mode z-index
`);

const FUNCTIONS = list(`
  var calc min max clamp abs sign round mod rem sin cos tan pow sqrt hypot
  color-mix linear-gradient radial-gradient conic-gradient repeating-linear-gradient
  repeating-radial-gradient repeating-conic-gradient
  translate translatex translatey translate3d scale scalex scaley rotate skew skewx skewy matrix
  perspective rotatex rotatey rotatez
  repeat minmax fit-content polygon circle ellipse inset path rect xywh
  cubic-bezier steps linear counter counters blur brightness contrast drop-shadow grayscale
  hue-rotate invert opacity saturate sepia env view scroll
`);

/** The named colors a model reaches for. Every color comes from the page's variables instead. */
const COLOR_NAMES = list(`
  white black red green blue yellow orange purple pink brown gray grey silver gold navy teal olive
  maroon lime aqua cyan magenta fuchsia beige ivory cream tan khaki coral salmon tomato crimson
  indigo violet lavender plum orchid turquoise chocolate sienna peru wheat linen snow azure
  whitesmoke gainsboro darkgray darkgrey lightgray lightgrey dimgray dimgrey slategray slategrey
  darkslategray darkslategrey midnightblue royalblue steelblue skyblue lightblue darkblue
  forestgreen seagreen darkgreen lightgreen darkred firebrick darkorange goldenrod darkgoldenrod
  cornsilk seashell oldlace floralwhite antiquewhite bisque blanchedalmond papayawhip moccasin
  peachpuff mistyrose lavenderblush honeydew mintcream aliceblue ghostwhite rebeccapurple
`);

const COLOR_PROPERTIES = /color$|^background|^border|^outline|shadow$|^fill$|^stroke$|^column-rule/;

const AT_RULES = list("media supports container keyframes");

const isWord = (char: string | undefined) =>
  char !== undefined &&
  ((char >= "a" && char <= "z") ||
    (char >= "A" && char <= "Z") ||
    (char >= "0" && char <= "9") ||
    char === "-" ||
    char === "_");

interface Scan {
  /** Why the value cannot be used at all. */
  refused?: string;
  words: string[];
  strings: string[];
  /** A color written by hand, "#a1b2c3". */
  hex?: string;
}

/**
 * Reads a value character by character. Escapes are refused, so a function or a name is always
 * spelled out: `url(` cannot hide.
 */
export function scanValue(value: string): Scan {
  const words: string[] = [];
  const strings: string[] = [];
  let hex: string | undefined;
  for (let i = 0; i < value.length; ) {
    const char = value[i] as string;
    if ("\\<{};@".includes(char)) return { refused: `the character ${char}`, words, strings };
    if (value.startsWith("/*", i)) return { refused: "a comment inside a value", words, strings };
    if (char === '"' || char === "'") {
      const end = value.indexOf(char, i + 1);
      if (end < 0 || value.slice(i, end).includes("\\"))
        return { refused: "an unclosed or escaped string", words, strings };
      strings.push(value.slice(i + 1, end));
      i = end + 1;
      continue;
    }
    if (char === "#") {
      let end = i + 1;
      while (isWord(value[end])) end++;
      hex ??= value.slice(i, end);
      i = end;
      continue;
    }
    if (isWord(char)) {
      let end = i;
      while (isWord(value[end])) end++;
      const word = value.slice(i, end).toLowerCase();
      if (value[end] === "(") {
        if (!FUNCTIONS.has(word)) return { refused: `${word}()`, words, strings };
      } else words.push(word);
      i = end;
      continue;
    }
    i++;
  }
  return { words, strings, ...(hex ? { hex } : {}) };
}

/** Punctuation and signs only: a text a visitor reads belongs to the site's data. */
const hasLetters = (text: string) => /[\p{L}\p{N}]/u.test(text);

export function filterCss(source: string): { css: string; problems: Problem[] } {
  const problems: Problem[] = [];
  const refuse = (detail: string, kind: Problem["kind"] = "css") => {
    if (!problems.some((item) => item.detail === detail)) problems.push({ kind, detail });
  };
  if (Buffer.byteLength(source) > MAX_CSS_BYTES) {
    return { css: "", problems: [{ kind: "size", detail: `CSS over ${MAX_CSS_BYTES} bytes` }] };
  }
  let root: postcss.Root;
  try {
    root = postcss.parse(source);
  } catch (error) {
    return { css: "", problems: [{ kind: "css", detail: `CSS does not parse: ${String(error)}` }] };
  }

  const declaration = (node: Declaration) => {
    const property = node.prop.toLowerCase();
    const custom = property.startsWith("--");
    const drop = (why: string, kind?: Problem["kind"]) => {
      refuse(`${node.prop}: ${why}`, kind);
      node.remove();
    };
    if (custom ? !/^--x-[a-z0-9-]+$/.test(property) : !PROPERTIES.has(property)) {
      return drop(custom ? "own variables start with --x-" : "property not allowed");
    }
    const scan = scanValue(node.value);
    if (scan.refused) return drop(`${scan.refused} not allowed`);
    if (scan.hex)
      return drop(`${scan.hex} written by hand, use the color variables`, "literal-color");
    const named = scan.words.find((word) => COLOR_NAMES.has(word));
    if (named && (custom || COLOR_PROPERTIES.test(property))) {
      return drop(`"${named}" written by hand, use the color variables`, "literal-color");
    }
    if (property === "position" && scan.words.includes("fixed")) return drop("fixed not allowed");
    if (property === "content" && scan.strings.some(hasLetters)) {
      return drop("text belongs in the texts, not in CSS", "loose-text");
    }
    if ((property === "font-family" || property === "font") && scan.strings.length > 0) {
      return drop("use var(--font-title), var(--font-body) or var(--font-detail)");
    }
    // "hidden" makes a box that could scroll, and what moves inside would follow that box, not the
    // page (motion.ts). "clip" looks the same and does not.
    if (/^overflow(-[xy])?$/.test(property))
      node.value = node.value.replace(/\bhidden\b/gi, "clip");
    // Only our base may insist: layers and !important would otherwise turn the order around.
    node.important = false;
    node.raws = { between: ":" };
  };

  const visit = (container: Container) => {
    for (const node of [...(container.nodes ?? [])]) {
      if (node.type === "comment") node.remove();
      else if (node.type === "decl") declaration(node);
      else if (node.type === "rule") {
        const rule = node as Rule;
        if (/[\\<{}@;]|\/\*/.test(rule.selector)) {
          refuse(`selector not allowed: ${rule.selector.slice(0, 60)}`);
          rule.remove();
        } else {
          rule.raws = {};
          visit(rule);
          if (rule.nodes.length === 0) rule.remove();
        }
      } else {
        const at = node as AtRule;
        const scan = scanValue(at.params);
        if (!AT_RULES.has(at.name.toLowerCase()) || scan.refused || !at.nodes) {
          refuse(`@${at.name} ${at.params.slice(0, 40)} not allowed`.trim());
          at.remove();
        } else {
          at.raws = { afterName: " " };
          visit(at as unknown as Container);
          if (at.nodes.length === 0) at.remove();
        }
      }
    }
  };
  visit(root);
  return { css: root.toString(), problems };
}

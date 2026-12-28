// Motion of a drawn page (E66, docs/freeform.md, "Motion"). The page has no script, so everything
// here is CSS: a clock on the first screen, the scroll below it. The drawing names movements in
// `data-motion`, or writes its own; what it leaves unnamed gets one from `motionFor`. The end of a
// movement is always the element as it was drawn, so without support, with reduced motion or in
// print the page is simply there.

/** Once, when the element comes into view: where it comes from. */
const FROM = {
  rise: "opacity:0;translate:0 2.25rem",
  down: "opacity:0;translate:0 -2.25rem",
  fade: "opacity:0",
  left: "opacity:0;translate:-3rem 0",
  right: "opacity:0;translate:3rem 0",
  zoom: "opacity:0;scale:.88",
  shrink: "opacity:0;scale:1.14",
  tilt: "opacity:0;translate:0 2rem;rotate:-4deg",
  swing: "opacity:0;rotate:8deg;translate:2rem 1rem",
  flip: "opacity:0;transform:perspective(60rem) rotateX(-50deg)",
  door: "opacity:0;transform:perspective(60rem) rotateY(45deg)",
  focus: "opacity:0;filter:blur(14px)",
  unveil: "clip-path:inset(0 0 100% 0)",
  wipe: "clip-path:inset(0 100% 0 0)",
  curtain: "clip-path:inset(0 50% 0 50%)",
  iris: "clip-path:circle(0% at 50% 50%)",
  type: "clip-path:inset(0 100% 0 0)",
  // Never transparent: it is usually the biggest thing on the first screen, painted at once.
  settle: "scale:1.07",
  expand: "clip-path:inset(6% 7% round 2rem)",
} as const;
type Entrance = keyof typeof FROM;
export const ENTRANCES = Object.keys(FROM) as Entrance[];

const OPEN = "clip-path:inset(0 0 0 0)";
/** A clip needs both ends written: from a shape to nothing it would jump half way. */
const TO: Partial<Record<Entrance, string>> = {
  unveil: OPEN,
  wipe: OPEN,
  curtain: OPEN,
  type: OPEN,
  iris: "clip-path:circle(75% at 50% 50%)",
  expand: "clip-path:inset(0 0 round 0)",
};

/** Movements the code prepares the element for (html.ts). */
export const TEXTS = ["letters", "mask", "words", "lit"] as const;
const PREPARED = [...TEXTS, "marquee", "draw", "cascade"] as const;

/** With the scroll, all the way through the screen. */
const SCROLL = {
  drift: "scale:1.2",
  parallax: "translate:0 2.5rem",
  sidle: "translate:4rem 0",
  turn: "rotate:-40deg",
} as const;
/** On and on, gently. */
const LOOPS = {
  float: ["bs-float", "6s", "infinite"],
  sway: ["bs-sway", "7s", "infinite"],
  breathe: ["bs-breathe", "5s", "infinite"],
  spin: ["bs-spin", "40s", "infinite"],
  glow: ["bs-glow", "2.6s", "4"],
} as const;
/** Answers to the pointer, the finger and the keyboard. */
export const ANSWERS = [
  "lift",
  "press",
  "sheen",
  "fill",
  "nudge",
  "lean",
  "line",
  "zoom-photo",
  "color-photo",
  "spotlight",
] as const;

const EXTRAS = [...Object.keys(SCROLL), ...Object.keys(LOOPS), ...ANSWERS, "underline", "back"];

/** Movements that hold everything inside: a second one there would only blur the first. */
const HOLDS = new Set<string>([
  ...ENTRANCES.filter((name) => name !== "expand"),
  ...PREPARED,
  "none",
]);
export const MOTIONS: ReadonlySet<string> = new Set([...HOLDS, "expand", ...EXTRAS]);

/** A title is split up to these sizes; a statement that lights up, up to `MAX_LIT` words. */
export const MAX_LETTERS = 28;
export const MAX_WORDS = 14;
export const MAX_LIT = 60;
/** Elements in a row wait for each other in steps, starting again after this many. */
export const STEPS = 4;

export interface Place {
  tag: string;
  /** Inside `<main>`. The header and the footer hold what a visitor looks for: they stay still. */
  main: boolean;
  first: boolean;
  /** One of a repeated list, with no other list inside. */
  item: boolean;
  /** Something around it moves already, or was told not to. */
  inside: boolean;
  /** Which section of the page it is in, from 1. */
  section: number;
}

/** What the code gives, one set per section in turn, so neighbors do not move alike. */
const SETS = [
  { title: "words", item: "rise", photo: "unveil" },
  { title: "mask", item: "zoom", photo: "right" },
  { title: "focus", item: "tilt", photo: "wipe" },
  { title: "left", item: "flip", photo: "zoom" },
  { title: "letters", item: "left", photo: "curtain" },
] as const;

/** The movement of what the drawing did not name. */
export function motionFor({ tag, main, first, item, inside, section }: Place): string | undefined {
  if (!main || inside) return undefined;
  const set = SETS[section % SETS.length] ?? SETS[0];
  if (tag === "h1") return "mask";
  if (tag === "img") return first ? "settle" : set.photo;
  if (item) {
    if (/^(li|article|div|figure|details)$/.test(tag)) return set.item;
    return tag === "p" || tag === "tr" ? "rise" : undefined;
  }
  if (tag === "h2") return set.title;
  // On the first screen nothing passes over the button or the address beside it.
  return /^(h3|p|dl|table)$/.test(tag) ? (first ? "fade" : "rise") : undefined;
}

/** What the drawing asked for. A name that does not exist is left out: it is not worth a fix. */
export const namesOf = (value: string | undefined): string[] => [
  ...new Set((value ?? "").split(/\s+/).filter((name) => MOTIONS.has(name))),
];

export const holds = (names: readonly string[]) => names.some((name) => HOLDS.has(name));

const pieces = (text: string) => text.split(/\s+/).filter(Boolean);
/** An entity is one letter. */
const letters = (word: string) => word.match(/&[a-z]+;|./gu) ?? [];

/**
 * A text, already escaped, cut for its movement. Undefined when it is too long for it. Letters are
 * read out one by one by some screen readers, so they are only for titles, which can carry a name.
 */
export function splitText(
  html: string,
  name: (typeof TEXTS)[number],
  tag: string,
): { html: string; label?: string } | undefined {
  const words = pieces(html);
  if (words.length > (name === "lit" ? MAX_LIT : MAX_WORDS)) return undefined;
  const wrap = (inside: (word: string) => string) =>
    words.map((word) => `<span class="bs-w">${inside(word)}</span>`).join(" ");
  if (name === "mask") return { html: wrap((word) => `<span class="bs-i">${word}</span>`) };
  if (name !== "letters") return { html: wrap((word) => word) };
  if (!/^h[1-4]$/.test(tag) || letters(words.join("")).length > MAX_LETTERS) return undefined;
  const cut = wrap((word) =>
    letters(word)
      .map((letter) => `<span class="bs-l">${letter}</span>`)
      .join(""),
  );
  return { html: `<span aria-hidden="true">${cut}</span>`, label: words.join(" ") };
}

const OUT = "cubic-bezier(.23,1,.32,1)";
const SHAPES = "path,line,polyline,polygon,circle,ellipse,rect";
const on = (name: string) => `[data-motion~="${name}"]`;
const any = (names: readonly string[]) => names.map(on).join(",");
const times = (count: number, make: (at: number) => string) =>
  Array.from({ length: count }, (_, at) => make(at)).join("\n");

const LONG = new Set<string>(["unveil", "wipe", "curtain", "iris", "type", "settle", "expand"]);
/** What carries an entrance (`--bs-in`) and something that goes on (`--bs-on`), together. */
const movers = `[data-motion],${on("cascade")}>*,${on("drift")}>img`;
const parts = `:is(${on("words")},${on("lit")})>.bs-w,.bs-i,.bs-l,.bs-u`;

/** Below the first screen the scroll moves the page. */
const below = 'main>:not([id="abertura"])';
const inside = (where: string, what: string) => `${where}:is(${what}),${where} :is(${what})`;
const AT = "var(--bs-at,0rem)";

/**
 * In a layer under the drawing's, so an animation of its own always wins. `backwards` and never
 * `both`: once it is over, a movement leaves nothing behind on the element.
 */
export const MOTION_CSS = `
${ENTRANCES.map((name) => `@keyframes bs-${name}{from{${FROM[name]}}${TO[name] ? `to{${TO[name]}}` : ""}}`).join("\n")}
${Object.entries(SCROLL)
  .map(([name, from]) => `@keyframes bs-${name}{from{${from}}}`)
  .join("\n")}
@keyframes bs-word{from{opacity:0;translate:0 .6em}}
@keyframes bs-letter{from{opacity:0;translate:0 .5em;rotate:12deg}}
@keyframes bs-mask{from{translate:0 115%}}
@keyframes bs-lit{from{opacity:.22}}
@keyframes bs-underline{from{background-size:0% .08em}}
@keyframes bs-draw{from{stroke-dasharray:1;stroke-dashoffset:1}to{stroke-dasharray:1;stroke-dashoffset:0}}
@keyframes bs-run{to{translate:-100% 0}}
@keyframes bs-float{50%{translate:0 -.6rem}}
@keyframes bs-sway{25%{rotate:1.5deg}75%{rotate:-1.5deg}}
@keyframes bs-breathe{50%{scale:1.03}}
@keyframes bs-spin{to{rotate:1turn}}
@keyframes bs-glow{50%{box-shadow:0 0 0 .6rem color-mix(in srgb,var(--primary) 22%,transparent)}}
@media screen and (prefers-reduced-motion:no-preference){
a{transition:scale .16s ${OUT}}
a:active{scale:.97}
${movers}{--bs-in:none;--bs-on:none;--bs-time:.8s;--bs-ease:${OUT};--bs-span:1s;--bs-line:auto;--bs-times:1;--bs-curve:ease-in-out}
${ENTRANCES.map((name) => `${on(name)}{--bs-in:bs-${name}${LONG.has(name) ? ";--bs-time:1.1s" : ""}${name === "type" ? ";--bs-ease:steps(24)" : ""}}`).join("\n")}
${on("cascade")}>*{--bs-in:bs-rise}
${Object.entries(LOOPS)
  .map(
    ([name, [frames, span, count]]) =>
      `${on(name)}{--bs-on:${frames};--bs-span:${span};--bs-times:${count}${name === "spin" ? ";--bs-curve:linear" : ""}}`,
  )
  .join("\n")}
${movers}{animation-name:var(--bs-in),var(--bs-on);animation-duration:var(--bs-time),var(--bs-span);animation-timing-function:var(--bs-ease),var(--bs-curve);animation-iteration-count:1,var(--bs-times);animation-fill-mode:backwards}
${on("words")}>.bs-w{animation:bs-word .7s ${OUT} backwards}
${on("lit")}>.bs-w{animation:bs-lit .5s linear backwards}
.bs-i{animation:bs-mask .9s ${OUT} backwards}
.bs-l{animation:bs-letter .6s ${OUT} backwards}
.bs-u{animation:bs-underline .9s ${OUT} .3s backwards}
${on("draw")} :is(${SHAPES}){animation:bs-draw 1.6s ${OUT} backwards}
${times(STEPS, (at) => `[data-step="${at}"],${on("cascade")}>:nth-child(${STEPS}n + ${at + 1}){animation-delay:${at * 80}ms;--bs-at:${at * 2.5}rem}`)}
${times(MAX_WORDS, (at) => `.bs-w:nth-child(${at + 1}){--bs-n:${at};--bs-at:${(at % 7) * 0.9}rem}`)}
${times(12, (at) => `.bs-l:nth-child(${at + 1}){--bs-k:${at};--bs-at:${at * 0.7}rem}`)}
:is(${on("words")},${on("mask")},${on("letters")}) :is(.bs-w,.bs-i,.bs-l){animation-delay:calc(var(--bs-n,0)*70ms + var(--bs-k,0)*30ms)}
@supports (animation-timeline:view()){
${Object.keys(SCROLL)
  .map(
    (name) =>
      `${name === "drift" ? `${on(name)}>img` : on(name)}{--bs-on:bs-${name};--bs-line:view();--bs-span:auto;--bs-curve:linear}`,
  )
  .join("\n")}
${movers}{animation-timeline:auto,var(--bs-line)}
${on("draw")}{view-timeline:--bs-draw}
${inside(below, movers)}{animation-timeline:view(),var(--bs-line);animation-duration:auto,var(--bs-span);animation-delay:0s;animation-range:entry min(60%,${AT}) entry calc(18rem + ${AT}),normal}
${inside(below, parts)}{animation-timeline:view();animation-duration:auto;animation-delay:0s;animation-range:entry min(60%,${AT}) entry calc(16rem + ${AT})}
${below} ${on("draw")} :is(${SHAPES}){animation-timeline:--bs-draw;animation-duration:auto;animation-range:entry 0% entry 20rem}
${below} ${on("lit")}>.bs-w{animation-range:entry calc(4rem + ${AT}) entry calc(20rem + ${AT})}
${inside("main>:last-child", movers)}{animation-range-end:entry min(100%,14rem),normal}
${inside("main>:last-child", parts)}{animation-range-end:entry min(100%,14rem)}
}
.bs-run{animation:bs-run 28s linear infinite}
${on("back")}>.bs-run{animation-direction:reverse}
${on("marquee")}:is(:hover,:focus-within)>.bs-run{animation-play-state:paused}
}
`.trim();

const met = (name: string) => `${on(name)}:is(:hover,:focus-visible,:focus-within)`;

/**
 * Outside the drawing's layer: what answers the visitor, what a movement needs to stand, and what
 * keeps the page whole when nothing moves. A moving photo is painted over what is not positioned,
 * so what comes after it is isolated: a text drawn over the photo stays over it.
 */
export const MOTION_BASE_CSS = `
.bs-w,.bs-i,.bs-l{display:inline-block}
${on("mask")}>.bs-w{overflow:clip;padding-block:.16em;margin-block:-.16em}
.bs-u{background:linear-gradient(currentColor,currentColor) 0 100%/100% .08em no-repeat}
img[data-motion]~*,:has(>img[data-motion])~*{isolation:isolate}
${any(["drift", "zoom-photo"])}{overflow:clip}
${on("marquee")}{display:flex;overflow:clip}
.bs-run{display:flex;flex:none;align-items:center;justify-content:space-around;gap:2.5rem;min-width:100%;padding-inline-end:2.5rem}
@media print,(prefers-reduced-motion:reduce){${on("marquee")}{display:block}.bs-run{flex-wrap:wrap}.bs-run[inert]{display:none}}
@media screen and (prefers-reduced-motion:no-preference){
@view-transition{navigation:auto}
${any(["lift", "press", "sheen", "fill", "nudge", "lean", "line"])}{transition:transform .24s ${OUT},box-shadow .24s ease,background-color .24s ease,background-size .35s ${OUT},background-position .6s ${OUT},color .24s ease,border-color .24s ease}
${on("press")}:active{transform:scale(.96)}
${any(["zoom-photo", "color-photo"])} img{transition:transform .7s ${OUT},filter .5s ease}
${on("spotlight")}>*{transition:opacity .3s ease}
@media (hover:hover) and (pointer:fine){
${met("lift")}{transform:translateY(-.35rem);box-shadow:0 1rem 2rem -.75rem color-mix(in srgb,var(--text) 45%,transparent)}
${met("nudge")}{transform:translateX(.4rem)}
${met("lean")}{transform:rotate(-1.5deg) scale(1.02)}
${met("zoom-photo")} img{transform:scale(1.06)}
${on("color-photo")} img{filter:grayscale(1)}
${met("color-photo")} img{filter:none}
${on("spotlight")}:has(>:hover)>:not(:hover){opacity:.75}
${on("line")}{background:linear-gradient(currentColor,currentColor) 0 100%/0% 2px no-repeat}
${met("line")}{background-size:100% 2px}
${on("fill")}{background-image:linear-gradient(color-mix(in srgb,currentColor 16%,transparent) 0 0);background-repeat:no-repeat;background-size:0% 100%}
${met("fill")}{background-size:100% 100%}
${on("sheen")}{background-image:linear-gradient(110deg,transparent 40%,color-mix(in srgb,currentColor 24%,transparent) 50%,transparent 60%);background-size:250% 100%;background-position:120% 0;background-repeat:no-repeat}
${met("sheen")}{background-position:-20% 0}
}
@supports (interpolate-size:allow-keywords) and selector(::details-content){
main{interpolate-size:allow-keywords}
main details::details-content{height:0;opacity:0;overflow:clip;transition:height .3s ${OUT},opacity .3s ease,content-visibility .3s allow-discrete}
main details[open]::details-content{height:auto;opacity:1}
}
.bs-float{animation:bs-zoom .5s ${OUT} backwards,bs-glow 2.6s ease-in-out 1.5s 3}
}
`.trim();

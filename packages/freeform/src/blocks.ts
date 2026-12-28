import type { DrawnPage } from "./contract.js";

// Our own blocks (E64, docs/freeform.md, "What the drawing does not show"). Whatever the drawing
// has no place for, because the client added it later or because the model failed, goes on the
// page in the drawing's colors and fonts, with no model call. They use the same slots and pass
// the same filter; their CSS is outside the drawing's layer, so it always wins.

/** The blocks' own words. Not the client's to edit: they only name what follows. */
export const BLOCK_TEXTS: Record<string, string> = {
  "bs-services": "O que fazemos",
  "bs-highlights": "Diferenciais",
  "bs-steps": "Como funciona",
  "bs-faq": "Perguntas frequentes",
  "bs-testimonials": "O que dizem os clientes",
  "bs-hours": "Horários",
  "bs-about": "Sobre",
  "bs-values": "No que acreditamos",
  "bs-numbers": "Em números",
  "bs-contact": "Contato",
  "bs-pages": "Conheça mais",
  "bs-order": "Chamar no WhatsApp",
  "bs-whatsapp": "Conversar no WhatsApp",
  "bs-phone": "Ligar",
  "bs-email": "Enviar e-mail",
  "bs-map": "Como chegar",
  "bs-before": "Antes",
  "bs-after": "Depois",
  "bs-soon":
    "Esta página fica pronta quando o site for publicado. Por enquanto, veja o que vai aparecer nela.",
};

const title = (key: string) => `<h2 class="bs-title" data-text="text.bs-${key}"></h2>`;

const items = (path: string) => `<ul class="bs-list">
<li class="bs-item" data-each="${path}">
<img class="bs-photo" data-photo="item.photo">
<div class="bs-pair" data-if="item.before"><figure><img class="bs-photo" data-photo="item.before"><figcaption data-text="text.bs-before"></figcaption></figure><figure><img class="bs-photo" data-photo="item.after"><figcaption data-text="text.bs-after"></figcaption></figure></div>
<h3 class="bs-name" data-text="item.name"></h3>
<p class="bs-detail" data-text="item.detail"></p>
<p data-text="item.description"></p>
<p class="bs-price" data-text="item.price"></p>
ORDER</li>
</ul>`;

const order = '<a class="bs-button" data-link="whatsapp:item" data-text="text.bs-order"></a>\n';
const itemList = (path: string, ordered: boolean) =>
  items(path).replace("ORDER", ordered ? order : "");

const lines = (path: string) =>
  `<div class="bs-text"><p data-each="${path}" data-text="item.text"></p></div>`;
const bullets = (path: string) =>
  `<ul class="bs-bullets"><li data-each="${path}" data-text="item.text"></li></ul>`;
const numbers = (path: string) =>
  `<dl class="bs-numbers"><div data-each="${path}"><dt data-text="item.label"></dt><dd data-text="item.value"></dd></div></dl>`;

/** Any kind of page or short list: `at` is "page" or "more.<id>" (content.ts, `kind`). */
const kindParts: Record<string, (at: string, ordered: boolean) => string> = {
  text: (at) => lines(`${at}.text`),
  groups: (at, ordered) =>
    `<div class="bs-group" data-each="${at}.groups"><h2 class="bs-subtitle" data-text="item.name"></h2>${itemList("item.items", ordered)}</div>`,
  photos: (at) =>
    `<ul class="bs-photos"><li data-each="${at}.photos"><img class="bs-photo" data-photo="item.photo"></li></ul>`,
  values: (at) => bullets(`${at}.values`),
  numbers: (at) => numbers(`${at}.numbers`),
  areas: (at) =>
    `<ul class="bs-bullets"><li data-each="${at}.areas" data-text="item.name"></li></ul>`,
};

const homeParts: Record<string, string> = {
  services: title("services") + itemList("services", true),
  highlights: title("highlights") + itemList("highlights", false),
  steps: title("steps") + itemList("steps", false),
  about: title("about") + lines("about"),
  values: title("values") + bullets("values"),
  numbers: title("numbers") + numbers("numbers"),
  faq: `${title("faq")}<div class="bs-faq"><details data-each="faq"><summary data-text="item.question"></summary><p data-text="item.answer"></p></details></div>`,
  testimonials: `${title("testimonials")}<ul class="bs-list"><li class="bs-item" data-each="testimonials"><p data-text="item.text"></p><p class="bs-name" data-text="item.name"></p></li></ul>`,
  hours: `${title("hours")}<dl class="bs-hours"><div data-each="hours"><dt data-text="item.days"></dt><dd data-text="item.time"></dd></div></dl><p data-text="hoursNote"></p>`,
  pages: `${title("pages")}<div class="bs-actions"><a class="bs-button bs-quiet" data-each="pages" data-link="page:{item.id}" data-text="item.name"></a></div>`,
  contact: `${title("contact")}<p class="bs-name" data-text="business.name"></p><p data-text="business.address"></p><p data-text="business.registration"></p><div class="bs-actions"><a class="bs-button" data-link="whatsapp" data-text="text.bs-whatsapp"></a><a class="bs-button bs-quiet" data-link="phone" data-text="text.bs-phone"></a><a class="bs-button bs-quiet" data-link="email" data-text="text.bs-email"></a><a class="bs-button bs-quiet" data-link="map" data-text="text.bs-map"></a></div>`,
};

const section = (id: string, inside: string, extra = "") =>
  `<section id="${id}" class="bs-block${extra}">\n${inside}\n</section>`;

/**
 * Sections for what is missing, one per kind. `blocks` are the names `missingOnHome` gives:
 * "services", "contact", "pages" or "more.<id>.<part>".
 */
export function blocksFor(blocks: readonly string[], ordered: (id: string) => boolean): string {
  const kinds = new Map<string, string[]>();
  const out: string[] = [];
  for (const name of new Set(blocks)) {
    const more = /^more\.([a-z-]+)\.([a-z]+)$/.exec(name);
    if (more?.[1] && more[2]) kinds.set(more[1], [...(kinds.get(more[1]) ?? []), more[2]]);
    else if (homeParts[name]) out.push(section(`bs-${name}`, homeParts[name]));
  }
  for (const [id, parts] of kinds) {
    const at = `more.${id}`;
    const inside = parts.map((part) => kindParts[part]?.(at, ordered(id)) ?? "").join("\n");
    out.push(section(`bs-${id}`, `<h2 class="bs-title" data-text="${at}.title"></h2>${inside}`));
  }
  return out.join("\n");
}

/** A whole inner page of our blocks, between the home page's header and footer. */
export function innerPageOf(
  home: DrawnPage,
  options: { ordered: boolean; soon?: boolean },
): DrawnPage {
  const parts = Object.values(kindParts).map((part) => part("page", options.ordered));
  const top = `<h1 class="bs-heading" data-text="page.title"></h1><p data-text="page.intro"></p>${
    options.soon ? '<p class="bs-notice" data-text="text.bs-soon"></p>' : ""
  }`;
  return {
    ...home,
    main: `${section("abertura", top, " bs-top")}\n${section("conteudo", parts.join("\n"))}`,
  };
}

/** Outside the drawing's layer, so a rule of its own for every `section` or `h2` does not reach. */
export const BLOCKS_CSS = `
.bs-block{max-width:72rem;margin:0 auto;padding:clamp(2.5rem,7vw,5rem) clamp(1.25rem,5vw,3rem);background:var(--background);color:var(--text);font-family:var(--font-body);font-size:1.0625rem;line-height:1.6;text-align:left}
main:has(>.bs-block){background:var(--background)}
.bs-top{padding-bottom:0}
.bs-heading,.bs-title{font-family:var(--font-title);font-weight:700;line-height:1.1;color:var(--text);margin:0 0 1rem;text-align:left}
.bs-heading{font-size:clamp(2.25rem,8vw,4rem)}
.bs-title{font-size:clamp(1.75rem,5vw,2.75rem)}
.bs-subtitle{font-family:var(--font-title);font-weight:700;font-size:1.5rem;color:var(--text);margin:2rem 0 1rem}
.bs-list,.bs-photos{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,17rem),1fr));gap:1.5rem;margin:1.5rem 0 0;padding:0}
.bs-item{display:flex;flex-direction:column;gap:.5rem;align-items:flex-start;padding:1.25rem;border-radius:16px;background:var(--surface);color:var(--text)}
.bs-photo{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:12px}
.bs-pair{display:grid;grid-template-columns:1fr 1fr;gap:.5rem;width:100%}
.bs-name{font-family:var(--font-title);font-weight:700;font-size:1.1875rem;color:var(--text)}
.bs-detail{font-size:.9375rem}
.bs-price{font-weight:700}
.bs-text{display:grid;gap:1rem;max-width:42rem}
.bs-bullets{display:grid;gap:.75rem;max-width:42rem;margin:1rem 0 0;padding:0 0 0 1.25rem;list-style:disc}
.bs-numbers,.bs-hours{display:grid;gap:1rem;margin:1rem 0 0;max-width:42rem}
.bs-numbers div,.bs-hours div{display:flex;flex-wrap:wrap;gap:.25rem 1rem;justify-content:space-between}
.bs-numbers dd,.bs-hours dd{font-weight:700}
.bs-faq{display:grid;gap:.75rem;max-width:46rem}
.bs-faq details{padding:0 1.25rem;border-radius:12px;background:var(--surface);color:var(--text)}
.bs-faq summary{padding:1rem 0;min-height:44px;font-weight:700}
.bs-faq p{padding:0 0 1rem}
.bs-actions{display:flex;flex-wrap:wrap;gap:.75rem;margin:1.5rem 0 0}
.bs-button{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:.625rem 1.25rem;border-radius:22px;background:var(--primary);color:var(--on-primary);font-weight:700;margin-top:auto}
.bs-quiet{background:var(--surface);color:var(--text);box-shadow:inset 0 0 0 1px currentColor}
.bs-link{display:inline-flex;align-items:center;min-height:44px;min-width:44px;text-decoration:underline;overflow-wrap:anywhere}
.bs-notice{margin:1.25rem 0 0;padding:1rem 1.25rem;border-radius:12px;background:var(--surface);color:var(--text);max-width:42rem}
`.trim();

export const PREVIEW_CSS = `
.bs-previa{position:relative;z-index:60;padding:.625rem 1rem;background:var(--text);color:var(--background);font-family:var(--font-body);font-size:.875rem;line-height:1.4;text-align:center}
a[aria-disabled]{cursor:default}
`.trim();
export const PREVIEW_BAND =
  '<p class="bs-previa">Prévia do seu site. Os botões de contato funcionam depois de publicar.</p>';

/** A footer of our own, for when the drawing's does not hold. */
export const BLOCK_FOOTER = `<footer class="bs-block bs-footer">
<p class="bs-name" data-text="business.name"></p>
<p data-text="business.address"></p>
<p data-text="business.registration"></p>
<div class="bs-actions"><a class="bs-link" data-each="pages" data-link="page:{item.id}" data-text="item.name"></a><a class="bs-link" data-link="phone" data-text="contact.phone"></a><a class="bs-link" data-link="email" data-text="contact.email"></a><a class="bs-link" data-link="map" data-text="text.bs-map"></a></div>
</footer>`;

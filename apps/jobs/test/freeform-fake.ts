import { type DrawingOptions, type DrawingTurn, ModelError, type ModelImage } from "@brotasites/ai";
import type { Session } from "../src/freeform/prototype.js";

// A model that costs nothing (E64): it answers the prototype's prompts with real drawings, in the
// format of the contract, so the whole run can be tried in Chromium.

const palettes: Record<string, object> = {
  "fiel-a-marca": {},
  evolucao: {},
  contraste: { background: "#1B1512", surface: "#2A211C", text: "#F7F1EA", muted: "#CDBFB2" },
};

const CSS = `
header{display:flex;flex-wrap:wrap;gap:1rem;justify-content:space-between;align-items:center;padding:1rem clamp(1rem,4vw,4rem)}
.name{display:inline-flex;align-items:center;min-height:44px;font:700 1.25rem/1.2 var(--font-title)}
nav{display:flex;gap:1rem}
nav a{display:inline-flex;align-items:center;min-height:44px;min-width:44px}
section{padding:clamp(3rem,8vw,7rem) clamp(1rem,4vw,4rem)}
#abertura{display:grid;gap:2rem;align-items:center}
h1{font-size:clamp(2.25rem,1rem + 5vw,5rem);overflow-wrap:anywhere;hyphens:auto}
h2{font-size:clamp(1.75rem,1rem + 2vw,3rem);margin-bottom:1.5rem}
.call{display:inline-flex;align-items:center;justify-self:start;min-height:48px;padding:.75rem 1.5rem;border-radius:999px;background:var(--primary);color:var(--on-primary)}
.big{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:1rem}
.services li{display:grid;gap:.25rem;padding:1rem 0;border-top:1px solid color-mix(in srgb,var(--text) 20%,transparent)}
.services h3{font-size:1.25rem;overflow-wrap:anywhere}
@media (min-width:60rem){#abertura{grid-template-columns:1fr 1fr}.services ul{columns:2;column-gap:3rem}.services li{break-inside:avoid}}`;

const HEADER = `<header><a class="name" data-link="home" data-text="business.name"></a><nav><a data-each="pages" data-link="page:{item.id}" data-text="item.name"></a></nav></header>`;
const MAIN = `<section id="abertura"><div><h1 data-text="text.opening"></h1><p data-text="business.city"></p><a class="call" data-link="whatsapp" data-text="text.call"></a></div><img class="big" data-photo="photos.0.photo"></section>
<section id="servicos" class="services"><h2 data-text="text.services"></h2><ul><li data-each="services"><h3 data-text="item.name"></h3><p data-text="item.description"></p><strong data-text="item.price"></strong></li></ul></section>`;

const colorsIn = (prompt: string) =>
  /Colors the client chose, in order: ([^\n]*?)\.\n/.exec(prompt)?.[1]?.split(", ") ?? ["#1D4E89"];

function sample(direction: string, brand: string[], broken: boolean): string {
  const [primary = "#1D4E89", second] = brand;
  const tokens = {
    colors: {
      background: "#FFFDF9",
      surface: "#F4EEE6",
      text: "#1C1917",
      muted: "#57534E",
      primary,
      onPrimary: "#FFFFFF",
      accent: second ?? primary,
      ...palettes[direction],
    },
    extra: {},
    fonts: { title: "bricolage-grotesque", body: "manrope" },
  };
  const css = broken ? `${CSS}\n.call{white-space:nowrap;width:140vw}` : CSS;
  return `=== ${direction}
--- sentence
As cores e o jeito do balcão, sem enfeite.
--- tokens
${JSON.stringify(tokens)}
--- texts
{"opening":"Do nosso jeito, todo dia","call":"Chamar no WhatsApp","services":"O que fazemos"}
--- css
${css}
--- header
${HEADER}
--- main
${MAIN}`;
}

const HOME = `=== home
--- texts
{"about":"Quem faz","faq":"Perguntas","hours":"Quando abre"}
--- css
.faq summary{min-height:44px;display:flex;align-items:center}
footer{padding:3rem clamp(1rem,4vw,4rem);background:var(--surface)}
footer a{display:inline-flex;align-items:center;min-height:44px;min-width:44px}
--- main
<section id="sobre" data-if="about"><h2 data-text="text.about"></h2><p data-each="about" data-text="item.text"></p></section>
${["destaques:highlights", "passos:steps"]
  .map((pair) => {
    const [id, key] = pair.split(":");
    return `<section id="${id}" data-if="${key}"><ul><li data-each="${key}"><h3 data-text="item.name"></h3><p data-text="item.description"></p></li></ul></section>`;
  })
  .join("\n")}
<section id="faq" class="faq" data-if="faq"><h2 data-text="text.faq"></h2><details data-each="faq"><summary data-text="item.question"></summary><p data-text="item.answer"></p></details></section>
--- footer
<footer id="contato"><h2 data-text="text.hours"></h2><p data-each="hours"><span data-text="item.days"></span> <span data-text="item.time"></span></p><p data-text="business.address"></p><a data-link="map" data-text="business.city"></a> <a data-link="phone" data-text="contact.phone"></a></footer>`;

const inner = (id: string) => `=== ${id}
--- css
.items{display:grid;gap:1rem}
--- main
<section id="abertura"><h1 data-text="page.title"></h1></section>
<section id="texto"><p data-each="page.text" data-text="item.text"></p><p data-each="page.values" data-text="item.text"></p><p data-each="page.numbers"><b data-text="item.value"></b> <span data-text="item.label"></span></p><img data-each="page.photos" data-photo="item.photo" class="big"></section>
<section data-each="page.groups"><h2 data-if="item.name" data-text="item.name"></h2><ul class="items"><li data-each="item.items"><h3 data-text="item.name"></h3><p data-text="item.description"></p><strong data-text="item.price"></strong><a class="call" data-link="whatsapp:item" data-text="text.call"></a></li></ul></section>`;

export class FakeSession implements Session {
  spentUsd = 0;
  readonly prompts: string[] = [];
  constructor(
    readonly options: Omit<DrawingOptions, "apiKey">,
    private readonly behavior: { broken?: string; stubborn?: boolean; down?: () => boolean } = {},
  ) {}

  async send(prompt: string, _images: ModelImage[] = []): Promise<DrawingTurn> {
    this.prompts.push(prompt);
    if (this.behavior.down?.()) throw new ModelError("Claude did not answer", true);
    this.spentUsd += 0.1;
    const page = /inner page "([a-z-]+)"/.exec(prompt)?.[1];
    const text = prompt.includes("Draw three samples")
      ? Object.keys(palettes)
          .map((name) => sample(name, colorsIn(prompt), this.behavior.broken === name))
          .join("\n")
      : prompt.includes("The client chose")
        ? HOME
        : prompt.startsWith("The owner of this business changed")
          ? '=== home\n--- texts\n{"opening":"Agora com mais novidades"}'
          : page
            ? inner(page)
            : `=== pagina\n--- css\n${CSS}${this.behavior.stubborn ? "\n.call{white-space:nowrap;width:140vw}" : ""}`;
    return {
      text,
      model: this.options.modelId,
      usage: { inputTokens: 0, outputTokens: 0, cacheWriteTokens: 0, cacheReadTokens: 0 },
      costUsd: 0.1,
      toolCalls: 0,
    };
  }

  async close() {
    return [];
  }
}

import { readFileSync } from "node:fs";
import { type SiteConfig13, siteConfig13Schema } from "@brotasites/schema/v1.3";
import { type Drawing, linksOf, type Photo, readTokens, type Tokens } from "../src/index.js";

export function exampleConfig(): SiteConfig13 {
  const file = new URL("../../../docs/site-config.example.v13.json", import.meta.url);
  return siteConfig13Schema.parse(JSON.parse(readFileSync(file, "utf8")));
}

export const photo = (name: string): Photo => ({
  src: `/images/${name}.jpg`,
  width: 1500,
  height: 1000,
  alt: "",
  focus: { x: 40, y: 60 },
});

export const photosOf = (config: SiteConfig13) =>
  new Map(
    [...JSON.stringify(config).matchAll(/"assetId":"([^"]+)"/g)].map((match) => [
      match[1] as string,
      photo(match[1] as string),
    ]),
  );

export const colors = {
  background: "#FFFBEB",
  surface: "#FEF3C7",
  text: "#1C1917",
  muted: "#57534E",
  primary: "#B45309",
  onPrimary: "#FFFFFF",
  accent: "#78350F",
};

export const tokens = readTokens({ colors, fonts: { title: "fraunces", body: "manrope" } })
  .tokens as Tokens;

export const links = linksOf(exampleConfig());

export const drawing: Drawing = {
  tokens,
  texts: { opening: "Pão quente às seis da manhã", call: "Encomendar" },
  css: ".item{display:grid;color:var(--text)}",
  html: `<header><p data-text="business.name"></p>
<nav><a data-each="pages" data-link="page:{item.id}" data-text="item.name"></a></nav></header>
<main><section id="abertura"><h1 data-text="text.opening"></h1><img data-photo="photos.0.photo" class="big">
<a data-link="whatsapp" data-text="text.call"></a></section>
<section id="servicos"><ul><li data-each="services" class="item"><h3 data-text="item.name"></h3><p data-text="item.description"></p><strong data-if="item.price" data-text="item.price"></strong><img data-photo="item.photo"></li></ul></section>
<section id="sobre"><p data-each="about" data-text="item.text"></p><p data-each="values" data-text="item.text"></p></section>
<section id="equipe"><div data-each="more.equipe.groups"><p data-each="item.items"><b data-text="item.name"></b></p></div></section>
<section id="faq"><details data-each="faq"><summary data-text="item.question"></summary><p data-text="item.answer"></p></details></section>
</main><footer><p data-text="business.address"></p><dl><div data-each="hours"><dt data-text="item.days"></dt><dd data-text="item.time"></dd></div></dl></footer>`,
};

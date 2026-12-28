import { describe, expect, it } from "vitest";
import { type Content, fillHtml, filterCss, renderPage } from "../src/index.js";
import { drawing, links } from "./fixture.js";

// E66: the page moves without a script, and is whole when nothing moves.

const content = {
  text: { title: "Feito na brasa", amp: "Zé & Cia", long: Array(70).fill("palavra").join(" ") },
  items: [1, 2, 3, 4, 5].map((at) => ({ name: `Item ${at}` })),
} as unknown as Content;
const fill = (html: string) => fillHtml(html, { content, links });

describe("the movement of each element", () => {
  it("gives one to what the drawing left without a name, and none to the header and the footer", () => {
    const { html, problems } = fill(
      '<header><p data-text="text.title"></p></header><main><section id="sobre"><h2 data-text="text.title"></h2><ul><li data-each="items"><p data-text="item.name"></p></li></ul></section></main><footer><p data-text="text.title"></p></footer>',
    );
    expect(problems).toEqual([]);
    expect(html).toContain('<h2 data-motion="mask"');
    expect(html.match(/<li data-motion="zoom"/g)).toHaveLength(5);
    // The fifth waits as long as the first; what is inside a moving item does not move again.
    expect([...html.matchAll(/data-step="(\d)"/g)].map((match) => match[1]).join("")).toBe("01230");
    expect(html).toContain("<p>Item 1</p>");
    expect(html).toMatch(/<header><p>.*<footer><p>/);
  });

  it("keeps what the drawing chose, stillness included, and adds an entrance to an answer", () => {
    const { html } = fill(
      '<main><section id="sobre"><h2 data-motion="left" data-text="text.title"></h2><div data-motion="none"><p data-text="text.title"></p></div><ul><li data-each="items" data-motion="lift" data-text="item.name"></li></ul></section></main>',
    );
    expect(html).toContain('<h2 data-motion="left"');
    expect(html).toContain('<div data-motion="none"><p>Feito na brasa</p>');
    expect(html).toContain('<li data-motion="zoom lift"');
  });

  it("does not move two sections in a row the same way", () => {
    const one = '<section><h2 data-text="text.title"></h2></section>';
    const { html } = fill(`<main>${one.repeat(5)}</main>`);
    const names = [...html.matchAll(/<h2[^>]* data-motion="(\w+)"/g)].map((match) => match[1]);
    expect(new Set(names).size).toBe(5);
  });

  it("leaves out a name that does not exist without asking for a paid fix", () => {
    const { html, problems } = fill(
      '<main><section id="sobre"><h2 data-motion="explode&quot;]{} rise" data-text="text.title"></h2></section></main>',
    );
    expect(problems).toEqual([]);
    expect(html).toContain('<h2 data-motion="rise"');
  });

  it("splits a title in words, and a text too long for it only rises", () => {
    const { html } = fill(
      '<main><section id="abertura"><h1 data-motion="words" data-text="text.title"></h1><p data-motion="lit" data-text="text.long"></p></section></main>',
    );
    expect(html).toContain(
      '<span class="bs-w">Feito</span> <span class="bs-w">na</span> <span class="bs-w">brasa</span></h1>',
    );
    expect(html).toContain('<p data-motion="rise"');
  });

  it("cuts a title in letters and keeps its name whole for who listens", () => {
    const { html } = fill(
      '<main><section id="abertura"><h1 data-motion="letters" data-text="text.amp"></h1><p data-motion="letters underline" data-text="text.title"></p></section></main>',
    );
    expect(html).toContain('aria-label="Zé &amp; Cia"');
    expect(html).toContain('<span class="bs-l">&amp;</span>');
    // A paragraph cannot carry a name: its words stay whole.
    expect(html).toContain(
      '<p data-motion="words underline"><span class="bs-u"><span class="bs-w">',
    );
  });

  it("writes a ribbon twice, the copy out of reach, and only on a div", () => {
    const { html } = fill(
      '<main><section id="faixa"><div data-motion="marquee"><span id="a" data-each="items" data-text="item.name"></span></div><ul data-motion="marquee"><li data-each="items" data-text="item.name"></li></ul></section></main>',
    );
    expect(html.match(/class="bs-run"/g)).toHaveLength(2);
    expect(html).toContain('<div class="bs-run" aria-hidden="true" inert><span>Item 1');
    expect(html).not.toContain('<ul data-motion="marquee"');
  });

  it("measures the lines of a drawing that draws itself", () => {
    const { html } = fill(
      '<main><section id="arte"><svg data-motion="draw" viewBox="0 0 9 9"><path pathLength="7" d="M0 0h9"/></svg><svg viewBox="0 0 9 9"><path d="M0 0h9"/></svg></section></main>',
    );
    expect(html.match(/pathLength="1"/g)).toHaveLength(1);
    expect(html).not.toContain('pathLength="7"');
  });
});

describe("the stylesheet", () => {
  const { css } = renderPage(drawing, { content: { ...content, business: {} }, links, title: "x" });

  it("moves only on a screen, for who did not ask for less, under the drawing's own rules", () => {
    expect(css).toContain("@layer reset,motion,site;");
    const base = css.slice(css.indexOf("@layer motion{"), css.indexOf("@layer site{"));
    const start = base.indexOf("@media screen and (prefers-reduced-motion:no-preference)");
    expect(
      base
        .slice(0, start)
        .replace(/@keyframes[^\n]*/g, "")
        .trim(),
    ).toBe("@layer motion{");
  });

  it("lets the drawing write its own movement with the scroll", () => {
    const own =
      "@keyframes a{from{opacity:0}}.a{animation:a linear backwards;animation-timeline:view();animation-range:entry 0% entry 100%}";
    const { css: kept, problems } = filterCss(own);
    expect(problems).toEqual([]);
    expect(kept).toContain("animation-timeline:view()");
  });

  it("follows the page, never a box that could scroll", () => {
    expect(filterCss(".a{overflow:hidden;overflow-x:auto}").css.replace(/\s/g, "")).toBe(
      ".a{overflow:clip;overflow-x:auto}",
    );
  });
});

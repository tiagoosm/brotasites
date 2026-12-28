import { describe, expect, it } from "vitest";
import { type Content, fillHtml, filterCss } from "../src/index.js";

// E64: what the model writes is never trusted. Each case is a way out of the page, or text that
// "Meu site" could not edit.

const content: Content = {
  business: { name: 'Zé & "Filhos" <script>alert(1)</script>', tagline: "" },
  services: [
    { name: "Pão", price: "" },
    { name: "Bolo", price: "R$ 35,00" },
  ],
  text: { a: "Olá" },
};
const fill = (html: string) => fillHtml(html, { content, links: { whatsapp: "https://wa.me/55" } });

describe("fillHtml", () => {
  it.each([
    "<script>alert(1)</script>",
    "<style>body{display:none}</style>",
    '<iframe src="https://evil.example"></iframe>',
    "<object data=x></object>",
    '<form action="https://evil.example"><input name=a></form>',
    "<svg><script>alert(1)</script></svg>",
    "<svg><foreignObject><div>x</div></foreignObject></svg>",
    "<svg><style>*{fill:url(https://evil.example)}</style></svg>",
    '<svg><use href="https://evil.example/a.svg#b"></use></svg>',
    '<svg><image href="https://evil.example/a.png"></image></svg>',
    '<svg><animate attributeName="href" values="javascript:alert(1)"></animate></svg>',
    "<math><mtext><table><mglyph><style><img src=x onerror=alert(1)></style></mglyph></table></mtext></math>",
    "<noscript><p title='</noscript><img src=x onerror=alert(1)>'></noscript>",
    '<meta http-equiv="refresh" content="0;url=https://evil.example">',
    '<link rel="stylesheet" href="https://evil.example/a.css">',
    '<base href="https://evil.example/">',
  ])("removes %s", (html) => {
    const { html: out, problems } = fill(html);
    expect(out).not.toMatch(/script|style|evil|onerror|alert|iframe|foreign|<use|<image|<math/i);
    expect(problems.length).toBeGreaterThan(0);
  });

  it("keeps no address, handler or inline style the model wrote", () => {
    const { html } = fill(
      '<div onclick="alert(1)" style="background:url(https://evil.example)" class="a"><a href="javascript:alert(1)" data-text="text.a"></a><a href="https://evil.example" data-text="text.a"></a><img src="https://evil.example/p.png" alt="x"></div>',
    );
    expect(html).toBe('<div class="a"></div>');
  });

  it("only paints a drawing with the page's variables or its own gradients", () => {
    const { html, problems } = fill(
      '<svg viewBox="0 0 10 10"><path d="M0 0h1" fill="var(--accent)"/><path d="M0 0h2" fill="#ff0000"/><path d="M0 0h3" fill="url(https://evil.example#a)"/><path d="M0 0h4" stroke="url(#g)"/></svg>',
    );
    expect(html).toContain('fill="var(--accent)"');
    expect(html).toContain('stroke="url(#g)"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toMatch(/ff0000|evil/);
    expect(problems.every((item) => item.kind === "literal-color")).toBe(true);
  });

  it("writes the client's words as text, never as markup", () => {
    expect(fill('<h1 data-text="business.name"></h1>').html).toBe(
      '<h1 data-fit="0">Zé &amp; &quot;Filhos&quot; &lt;script&gt;alert(1)&lt;/script&gt;</h1>',
    );
  });

  it("reports loose text and leaves it out", () => {
    const { html, problems } = fill("<p>Desde 1998 <b data-text='text.a'></b></p>");
    expect(html).toBe("<p><b>Olá</b></p>");
    expect(problems[0]?.kind).toBe("loose-text");
  });

  it("repeats an item, and an empty field leaves with its element", () => {
    const { html, used } = fill(
      '<ul><li data-each="services"><b data-text="item.name"></b><i data-text="item.price"></i></li></ul>',
    );
    expect(html).toBe("<ul><li><b>Pão</b></li><li><b>Bolo</b><i>R$ 35,00</i></li></ul>");
    expect(used.has("services")).toBe(true);
  });

  it("tells an empty field from one that does not exist", () => {
    expect(fill('<p data-text="business.tagline"></p>').problems).toEqual([]);
    expect(fill('<p data-text="business.rating"></p>').problems[0]?.kind).toBe("slot");
    expect(fill('<p data-text="business.constructor"></p>').problems[0]?.kind).toBe("slot");
  });

  it("removes a button whose contact the client does not have", () => {
    const { html, problems } = fill('<a data-link="phone" data-text="text.a"></a>');
    expect([html, problems]).toEqual(["", []]);
  });
});

describe("filterCss", () => {
  it.each([
    "@import url(https://evil.example/a.css);",
    "@import 'https://evil.example/a.css';",
    "@font-face{font-family:x;src:url(https://evil.example/f.woff2)}",
    "@layer reset{a{color:var(--text)}}",
    "a{background:url(https://evil.example/a.png)}",
    "a{background:u\\72l(https://evil.example/a.png)}",
    "a{background:URL('https://evil.example/a.png')}",
    'a{background:image-set("https://evil.example/a.png" 1x)}',
    "a{--x-a:url(https://evil.example)}",
    "a{--background:var(--evil)}",
    "a{behavior:url(evil.htc)}",
    "a{width:expression(alert(1))}",
    ".evil{position:fixed;inset:0}".replace("inset:0", ""),
    "a:hover{background:/**/url(//evil.example)}",
  ])("removes %s", (css) => {
    const { css: out, problems } = filterCss(css);
    expect(out).not.toMatch(/evil|url|import|font-face|expression|fixed|@layer/i);
    expect(problems.length).toBeGreaterThan(0);
  });

  it("cannot insist over the fixed base", () => {
    expect(filterCss("body{overflow-x:visible!important}").css).not.toContain("important");
  });

  it("wants every color from the variables", () => {
    const { css, problems } = filterCss(
      "a{color:#fff}b{background:white}i{color:color-mix(in srgb,var(--text) 60%,transparent)}u{font-family:var(--x-white)}",
    );
    expect(css).not.toMatch(/#fff|:white/);
    expect(css).toContain("color-mix(in srgb,var(--text) 60%,transparent)");
    expect(problems.map((item) => item.kind)).toEqual(["literal-color", "literal-color"]);
  });

  it("keeps words out of generated content, and lets signs in", () => {
    const { css, problems } = filterCss('a::after{content:"Promoção"}b::after{content:"→"}');
    expect(css).not.toContain("Promoção");
    expect(css).toContain('"→"');
    expect(problems[0]?.kind).toBe("loose-text");
  });

  it("leaves a normal stylesheet alone", () => {
    const { css, problems } = filterCss(
      ".a{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr));font:600 clamp(2rem,1rem + 5vw,6rem)/1 var(--font-title);--x-gap:clamp(1rem,3vw,2rem)}@media (min-width:60rem){.a>li:nth-child(2n){translate:0 var(--x-gap)}}@keyframes in{from{opacity:0;transform:translateY(8px)}to{opacity:1}}",
    );
    expect(problems).toEqual([]);
    expect(css).toContain("@media (min-width:60rem)");
    expect(css).toContain("@keyframes in");
  });

  it("answers a stylesheet that does not parse with a problem, not an error", () => {
    expect(filterCss("a{color:").problems[0]?.kind).toBe("css");
  });
});

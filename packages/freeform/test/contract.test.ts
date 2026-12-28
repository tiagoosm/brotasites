import { describe, expect, it } from "vitest";
import { parseAnswer, readDrawing, withFix } from "../src/index.js";
import { colors } from "./fixture.js";

const tokens = JSON.stringify({ colors, fonts: { title: "fraunces", body: "manrope" } });
const answer = `A ideia é o balcão.
=== fiel-a-marca
--- sentence
As cores do pão no balcão.
--- tokens
${tokens}
--- texts
{"opening":"Pão quente","Bad Key":"x"}
--- css
\`\`\`css
.a{color:var(--text)}
\`\`\`
--- main
<section id="abertura"><h1 data-text="text.opening"></h1></section>
=== evolucao
--- css
.b{}`;

describe("parseAnswer", () => {
  it("reads each drawing's parts, without the fences", () => {
    const parsed = parseAnswer(answer);
    expect([...parsed.keys()]).toEqual(["fiel-a-marca", "evolucao"]);
    expect(parsed.get("fiel-a-marca")?.css).toBe(".a{color:var(--text)}");
    const { page, problems } = readDrawing(parsed.get("fiel-a-marca"), "fiel-a-marca", []);
    expect(page?.texts).toEqual({ opening: "Pão quente" });
    expect(problems.map((item) => item.detail)).toEqual(["texts.Bad Key is not valid"]);
    expect(readDrawing(parsed.get("evolucao"), "evolucao", []).page).toBeUndefined();
  });

  it("applies a fix part by part and ignores broken tokens", () => {
    const { page } = readDrawing(parseAnswer(answer).get("fiel-a-marca"), "fiel-a-marca", []);
    if (!page) throw new Error("no page");
    const fixed = withFix(page, { css: ".a{}", tokens: "{}", texts: '{"opening":"Olá"}' });
    expect(fixed).toEqual({ ...page, css: ".a{}", texts: { opening: "Olá" } });
  });
});

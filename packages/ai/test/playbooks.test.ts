import { readFileSync } from "node:fs";
import { familyInfo } from "@brotasites/schema/v1.2";
import { describe, expect, it } from "vitest";
import {
  checkFacts,
  checkStyle,
  parsePlaybook,
  playbookFamilies,
  playbookFor,
} from "../src/index.js";

/** The quoted example copy of a section: what the model is told to write like. */
function goodExamples(text: string): Record<string, string> {
  const section = /## Good examples\n([\s\S]*?)(?:\n## |$)/.exec(text)?.[1] ?? "";
  return Object.fromEntries(
    section
      .split("\n")
      .flatMap((line) => /^- [^"]*"([^"]+)"/.exec(line)?.[1] ?? [])
      .map((example, index) => [`example.${index}`, example]),
  );
}

describe("playbooks", () => {
  it("has its own playbook for every family (E63)", () => {
    expect([...playbookFamilies].sort()).toEqual(Object.keys(familyInfo).sort());
    for (const family of playbookFamilies) {
      const playbook = playbookFor(family);
      expect(playbook.version).toMatch(new RegExp(`^${family}@\\d+\\+common@6$`));
      expect(playbook.version.length, "the schema's limit").toBeLessThanOrEqual(40);
      expect(playbook.banned).toEqual(
        expect.arrayContaining(["excelência", "descubra", "venha conhecer"]),
      );
    }
  });

  it("teaches the texts the AI still writes, not only the opening", () => {
    for (const family of playbookFamilies) {
      const { text } = playbookFor(family);
      expect(text, family).toContain("## What the visitor wants to know");
      expect(text, family).toContain("## Examples: little from the client, honest text");
      const examples = /## Good examples\n([\s\S]*?)\n## /.exec(text)?.[1] ?? "";
      for (const label of ["About", "Final call"]) {
        expect(examples, `${family}: ${label}`).toContain(`- ${label}`);
      }
      expect(Object.keys(goodExamples(text)).length, family).toBeGreaterThanOrEqual(4);
    }
  });

  it("never breaks its own rules in its good examples", () => {
    for (const family of playbookFamilies) {
      const { text, banned } = playbookFor(family);
      const examples = goodExamples(text);
      expect(checkStyle(examples, banned, [], []), family).toEqual([]);
      // Claims (award, "o melhor", guaranteed) and spelled-out numbers never pass the checks.
      const thrownAway = checkFacts(examples, { texts: [] }).filter(
        (issue) => issue.kind === "claim" || issue.kind === "number-word",
      );
      expect(thrownAway, family).toEqual([]);
    }
  });

  it("keeps the instructions short enough to be read as rules", () => {
    for (const family of playbookFamilies) {
      expect(playbookFor(family).text.length, family).toBeLessThan(11_500);
    }
  });

  it("refuses a playbook without front matter", () => {
    expect(() => parsePlaybook("# no front matter")).toThrow();
    const file = readFileSync(new URL("../playbooks/common.md", import.meta.url), "utf8");
    expect(parsePlaybook(file).family).toBe("common");
  });
});

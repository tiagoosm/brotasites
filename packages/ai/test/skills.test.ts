import { describe, expect, it } from "vitest";
import { productSkills, skillsText, uploadSkills } from "../src/index.js";

// E64, step 5: the product's own skills, and their upload against a fake API.

const skills = productSkills();

describe("product skills", () => {
  it("follow the format Anthropic accepts", () => {
    expect(skills.length).toBeGreaterThanOrEqual(5);
    expect(skills.length).toBeLessThanOrEqual(20);
    for (const { name, description, source } of skills) {
      expect(name).not.toMatch(/anthropic|claude/);
      expect(`${name}${description}`).not.toMatch(/[<>]/);
      expect(source.length).toBeLessThan(8000);
    }
  });

  it("carry no code, link, secret or em dash", () => {
    for (const { source } of skills) {
      expect(source).not.toMatch(/https?:\/\/|<script|javascript:|sk-ant|—/i);
    }
  });

  it("read as one text, each under its name", () => {
    const text = skillsText();
    for (const { name } of skills) expect(text).toContain(`<skill name="${name}">`);
    expect(text).not.toContain("description:");
  });
});

describe("uploadSkills", () => {
  function fakeWorkspace() {
    const kept: { id: string; display_name: string; latest_version_id: string }[] = [];
    let uploads = 0;
    const fetch = async (_url: string | URL | Request, init?: RequestInit) => {
      const headers = { "content-type": "application/json" };
      if (init?.method?.toUpperCase() !== "POST") {
        return new Response(JSON.stringify({ data: kept, has_more: false, next_page: null }), {
          headers,
        });
      }
      uploads++;
      const form = init.body as FormData;
      const skill = {
        id: `skill_${uploads}`,
        type: "skill",
        display_name: String(form.get("display_name")),
        latest_version_id: `skver_${uploads}`,
      };
      kept.push(skill);
      return new Response(JSON.stringify(skill), { headers });
    };
    return {
      options: { apiKey: "test-key", fetch: fetch as typeof globalThis.fetch },
      kept,
      count: () => uploads,
    };
  }

  it("uploads each skill once and pins it to its version", async () => {
    const workspace = fakeWorkspace();
    const first = await uploadSkills(workspace.options);
    expect(first[0]).toEqual({ skillId: "skill_1", version: "skver_1" });
    expect(await uploadSkills(workspace.options)).toEqual(first);
    expect(workspace.count()).toBe(skills.length);
  });

  it("uploads a changed skill again, and leaves the old one as it was", async () => {
    const workspace = fakeWorkspace();
    await uploadSkills(workspace.options);
    const changed = skills.map((skill, at) =>
      at === 0 ? { ...skill, hash: "changed00000" } : skill,
    );
    const pinned = await uploadSkills(workspace.options, changed);
    expect(workspace.count()).toBe(skills.length + 1);
    expect(pinned[0]?.version).toBe(`skver_${skills.length + 1}`);
  });
});

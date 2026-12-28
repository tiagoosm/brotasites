import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import Anthropic, { toFile } from "@anthropic-ai/sdk";
import type { PinnedSkill } from "./drawing.js";
import { packageFolder } from "./package-folder.js";

// E64, step 5: the product's own skills (packages/ai/skills), written by us and versioned here.
// They carry craft, never rules the page depends on: those live in the instructions every page
// gets and in code (the filter and the checks), so a page made without them is still safe.
// Two ways to give them to the model: uploaded and pinned (uploadSkills) or as text in the
// instructions (skillsText).

export interface ProductSkill {
  name: string;
  description: string;
  /** The whole SKILL.md, front matter included. */
  source: string;
  /** The instructions without the front matter. */
  text: string;
  /** Changes with the file: a changed skill is another upload, never an edited one. */
  hash: string;
}

const FRONT = /^---\nname: ([a-z0-9-]{1,64})\ndescription: (.{1,1024})\n---\n+/;

export function productSkills(): ProductSkill[] {
  const folder = packageFolder("skills");
  return readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .map((name) => {
      const source = readFileSync(new URL(`${name}/SKILL.md`, folder), "utf8");
      const front = FRONT.exec(source);
      if (front?.[1] !== name || !front[2]) throw new Error(`Skill ${name}: bad front matter`);
      return {
        name,
        description: front[2],
        source,
        text: source.slice(front[0].length).trim(),
        hash: createHash("sha256").update(source).digest("hex").slice(0, 12),
      };
    });
}

/** The same skills as one text, for the instructions. */
export function skillsText(skills: readonly ProductSkill[] = productSkills()): string {
  return skills
    .map((skill) => `<skill name="${skill.name}">\n${skill.text}\n</skill>`)
    .join("\n\n");
}

/** How a skill is named in Anthropic's workspace: the name and the content it holds. */
const label = (skill: ProductSkill) => `brotasites-${skill.name}-${skill.hash}`;

/**
 * Uploads the skills that are not there yet and returns each pinned to its version. Found by
 * content, so running it again uploads nothing. It costs no tokens and carries no client data.
 */
export async function uploadSkills(
  options: { apiKey?: string; fetch?: typeof fetch },
  skills: readonly ProductSkill[] = productSkills(),
): Promise<PinnedSkill[]> {
  const client = new Anthropic({
    apiKey: options.apiKey,
    ...(options.fetch ? { fetch: options.fetch } : {}),
  });
  const there = new Map<string, PinnedSkill>();
  for await (const skill of client.skills.list({ source: "custom" })) {
    there.set(skill.display_name, { skillId: skill.id, version: skill.latest_version_id });
  }
  const pinned: PinnedSkill[] = [];
  for (const skill of skills) {
    const found = there.get(label(skill));
    if (found) {
      pinned.push(found);
      continue;
    }
    const created = await client.skills.create({
      display_name: label(skill),
      files: [
        await toFile(Buffer.from(skill.source), `${skill.name}/SKILL.md`, {
          type: "text/markdown",
        }),
      ],
    });
    pinned.push({ skillId: created.id, version: created.latest_version_id });
  }
  return pinned;
}

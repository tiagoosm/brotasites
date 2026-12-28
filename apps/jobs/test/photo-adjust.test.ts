import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { syntheticPhoto } from "@brotasites/generator";
import { describe, expect, it } from "vitest";
import { prepareWorkspace } from "../src/workspace.js";

// E64: which photos the job corrects.
const ids = [1, 2, 3, 4].map((n) => `00000000-0000-4000-8000-00000000000${n}`) as [
  string,
  string,
  string,
  string,
];

describe("photo correction in the job", () => {
  it("corrects only what the client left on, and never a before and after", async () => {
    const data = await syntheticPhoto("subject-left");
    const store = {
      listAssets: async () => ids.map((id) => ({ id, kind: "image" as const })),
      downloadAsset: async () => data,
    };
    const [on, off, before, item] = ids;
    const workspace = await prepareWorkspace(store as never, "site", {
      photos: [
        { assetId: on, alt: "", adjust: true },
        { assetId: off, alt: "" },
        { assetId: before, alt: "", use: "antes", adjust: true },
      ],
      services: [{ name: "Sola", photo: { assetId: item, alt: "", adjust: true } }],
    });
    try {
      const focus = JSON.parse(
        await readFile(join(workspace.dir, "assets", "photo-focus.json"), "utf8"),
      );
      expect(Object.keys(focus).sort()).toEqual([on, item].sort());
      expect(focus[on].x).toBeLessThan(40);
      for (const id of ids) await stat(join(workspace.dir, "assets", `${id}.webp`));
    } finally {
      await workspace.dispose();
    }
  });
});

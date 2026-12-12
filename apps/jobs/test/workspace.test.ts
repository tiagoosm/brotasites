import { deflateSync } from "node:zlib";
import { LOGO_LOW_RESOLUTION_WARNING } from "@brotasites/generator";
import { describe, expect, it } from "vitest";
import type { AssetRecord, PipelineStore } from "../src/store.js";
import { prepareWorkspace } from "../src/workspace.js";

// E57 PR 2: the workspace carries the logo's facts and a small PNG for the vision task.

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (data: Buffer) => {
  let c = 0xffffffff;
  for (const byte of data) c = (crcTable[(c ^ byte) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type: string, data: Buffer) => {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
};

/** A black RGB PNG with a white block in the middle (a synthetic logo, no client image). */
function logo(width: number, height: number): Uint8Array {
  const rows: Buffer[] = [];
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(1 + width * 3);
    for (let x = 0; x < width; x++) {
      const inside = x > width * 0.2 && x < width * 0.8 && y > height * 0.3 && y < height * 0.7;
      row.fill(inside ? 255 : 0, 1 + x * 3, 4 + x * 3);
    }
    rows.push(row);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.concat(rows))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** Width and height from a PNG's IHDR. */
const pngSize = (png: Buffer) => [png.readUInt32BE(16), png.readUInt32BE(20)] as const;

function storeWith(data: Uint8Array): PipelineStore {
  const record: AssetRecord = {
    id: "logo-1",
    bucket: "b",
    storagePath: "s/site-1/logo",
    kind: "logo",
  };
  return {
    listAssets: async () => [record],
    downloadAsset: async () => data,
  } as unknown as PipelineStore;
}

describe("workspace logo", () => {
  it("keeps the logo's facts and a PNG of at most 512 px with its hash", async () => {
    const workspace = await prepareWorkspace(storeWith(logo(1600, 600)), "site-1");
    try {
      expect(workspace.logoFacts?.background).toEqual({ kind: "solid", hex: "#000000" });
      expect(workspace.logoPng?.hash).toMatch(/^[0-9a-f]{64}$/);
      const png = Buffer.from(workspace.logoPng?.data ?? "", "base64");
      expect(png.subarray(1, 4).toString()).toBe("PNG");
      expect(Math.max(...pngSize(png))).toBeLessThanOrEqual(512);
      expect(workspace.warnings).not.toContain(LOGO_LOW_RESOLUTION_WARNING);
    } finally {
      await workspace.dispose();
    }
  });

  it("warns the client about a small logo", async () => {
    const workspace = await prepareWorkspace(storeWith(logo(120, 80)), "site-1");
    try {
      expect(workspace.warnings).toContain(LOGO_LOW_RESOLUTION_WARNING);
    } finally {
      await workspace.dispose();
    }
  });
});

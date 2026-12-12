import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { cleanImage } from "../src/image-pipeline.js";

// E57 PR 2: synthetic logos only, drawn here (never a client image).

const svg = (width: number, height: number, body: string) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${body}</svg>`,
  );

async function draw(
  width: number,
  height: number,
  body: string,
  format: "png" | "jpeg" = "png",
): Promise<Buffer> {
  const image = sharp(svg(width, height, body));
  return format === "jpeg" ? image.jpeg({ quality: 95 }).toBuffer() : image.png().toBuffer();
}

const mark = (w: number, h: number, fill: string) =>
  `<rect x="${w * 0.2}" y="${h * 0.3}" width="${w * 0.6}" height="${h * 0.4}" fill="${fill}"/>`;

async function facts(data: Buffer) {
  const result = await cleanImage(data, { kind: "logo" });
  if (!result.logo) throw new Error("no logo facts");
  return result.logo;
}

describe("logo facts", () => {
  it("solid black: the header can take #000000, the letters are light", async () => {
    const logo = await facts(
      await draw(600, 200, `<rect width="600" height="200" fill="#000"/>${mark(600, 200, "#fff")}`),
    );
    expect(logo.background).toEqual({ kind: "solid", hex: "#000000" });
    expect(logo.content.tone).toBe("light");
    expect(logo.shape).toBe("wide");
  });

  it("solid white JPEG: white background, dark letters", async () => {
    const logo = await facts(
      await draw(
        600,
        300,
        `<rect width="600" height="300" fill="#fff"/>${mark(600, 300, "#1a1a1a")}`,
        "jpeg",
      ),
    );
    expect(logo.background).toEqual({ kind: "solid", hex: "#FFFFFF" });
    expect(logo.content.tone).toBe("dark");
  });

  it("transparent dark", async () => {
    const logo = await facts(await draw(500, 300, mark(500, 300, "#1a1a1a")));
    expect(logo.background).toEqual({ kind: "transparent" });
    expect(logo.content.tone).toBe("dark");
  });

  it("transparent light", async () => {
    const logo = await facts(await draw(500, 300, mark(500, 300, "#f2f2f2")));
    expect(logo.background).toEqual({ kind: "transparent" });
    expect(logo.content.tone).toBe("light");
  });

  it("transparent pixels stored as RGB black are still transparent", async () => {
    const width = 400;
    const height = 200;
    const pixels = Buffer.alloc(width * height * 4); // all 0,0,0,0
    for (let y = 60; y < 140; y++) {
      for (let x = 80; x < 320; x++) {
        const offset = (y * width + x) * 4;
        pixels.fill(255, offset, offset + 4);
      }
    }
    const data = await sharp(pixels, { raw: { width, height, channels: 4 } })
      .png()
      .toBuffer();
    const logo = await facts(data);
    expect(logo.background).toEqual({ kind: "transparent" });
    expect(logo.content.tone).toBe("light");
  });

  it("gradient: complex, with its border color", async () => {
    const logo = await facts(
      await draw(
        500,
        300,
        `<defs><linearGradient id="g"><stop offset="0" stop-color="#ff0000"/><stop offset="1" stop-color="#0000ff"/></linearGradient></defs><rect width="500" height="300" fill="url(#g)"/>${mark(500, 300, "#fff")}`,
      ),
    );
    expect(logo.background.kind).toBe("complex");
    if (logo.background.kind === "complex")
      expect(logo.background.border).toMatch(/^#[0-9A-F]{6}$/);
  });

  it("photo: complex", async () => {
    const width = 400;
    const height = 300;
    const pixels = Buffer.alloc(width * height * 3);
    for (let i = 0; i < pixels.length; i++) pixels[i] = (i * 7919) % 251;
    const data = await sharp(pixels, { raw: { width, height, channels: 3 } })
      .jpeg()
      .toBuffer();
    const logo = await facts(data);
    expect(logo.background.kind).toBe("complex");
  });

  it("very wide: wide and sharp enough", async () => {
    const logo = await facts(
      await draw(1200, 150, `<rect x="20" y="10" width="1160" height="130" fill="#123456"/>`),
    );
    expect(logo.shape).toBe("wide");
    expect(logo.aspect).toBeGreaterThan(8);
    expect(logo.lowResolution).toBe(false);
  });

  it("square", async () => {
    const logo = await facts(
      await draw(400, 400, `<circle cx="200" cy="200" r="180" fill="#123456"/>`),
    );
    expect(logo.shape).toBe("square");
    expect(logo.lowResolution).toBe(false);
  });

  it("tiny: low resolution, with a warning, and no failure", async () => {
    const result = await cleanImage(await draw(64, 64, mark(64, 64, "#123456")), {
      kind: "logo",
    });
    expect(result.logo?.lowResolution).toBe(true);
    expect(result.logo?.width).toBe(result.width);
  });

  it("a wide wordmark under 88 px tall is low resolution", async () => {
    const logo = await facts(await draw(600, 80, mark(600, 80, "#123456")));
    expect(logo.shape).toBe("wide");
    expect(logo.lowResolution).toBe(true);
  });

  it("photos get no logo facts", async () => {
    const result = await cleanImage(await draw(400, 300, mark(400, 300, "#123456")));
    expect(result.logo).toBeUndefined();
  });
});

// Generates the example site of video-porta.mp4 (Doce Lar, a made-up business) with the real
// production pipeline, and captures it by day and by night. AI_MODE=simulated: no model call.
// Build apps/jobs first, then: node scripts/gerar-doce-lar.mjs
import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createRequire } from "node:module";
const J = new URL("../../../../apps/jobs", import.meta.url).pathname;
const req = createRequire(J + "/package.json");
const { chromium } = req("@playwright/test");
const ai = await import(req.resolve("@brotasites/ai"));
const evals = await import(req.resolve("@brotasites/ai/evals"));
const rev = await import(req.resolve("@brotasites/reviewer"));
const { MemoryStore } = await import(J + "/dist/memory-store.js");
const { JOB_KINDS, runJob } = await import(J + "/dist/pipeline.js");
const { CHROMIUM_ARGS } = await import(J + "/dist/screenshots.js");
const { draftForState, photosForState } = await import(
  J + "/dist/contact-sheet/states.js"
);
const { realpathSync } = await import("node:fs");
const tdir = realpathSync(join(J, "node_modules/@brotasites/templates"));
const fixtureAssets = join(tdir, "e2e/fixture-v12/assets");
const OUT = new URL("../out/doce-lar", import.meta.url).pathname;
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({
  args: CHROMIUM_ARGS,
  executablePath: "/opt/pw-browsers/chromium",
});
let tag = "";
let n = 0;
const shoot = async (distDir) => {
  const server = await rev.serveDir(distDir);
  const shots = [];
  try {
    for (const vp of [
      { width: 1280, height: 800, s: 1 },
      { width: 390, height: 844, s: 1 },
      {
        width: 390,
        height: 844,
        s: 2.77,
        hi: true,
        at: "2026-12-23T14:10:00-03:00",
        nome: "dia",
      },
      {
        width: 390,
        height: 844,
        s: 2.77,
        hi: true,
        at: "2026-12-23T21:43:00-03:00",
        nome: "noite",
      },
    ]) {
      const ctx = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: vp.s,
        reducedMotion: "reduce",
        locale: "pt-BR",
        timezoneId: "America/Sao_Paulo",
      });
      await ctx.addInitScript(rev.KEEP_NAMES_SHIM);
      const origin = new URL(server.url).origin;
      await ctx.route("**/*", (r) =>
        r.request().url().startsWith(origin) ? r.continue() : r.abort(),
      );
      const page = await ctx.newPage();
      if (vp.at) await page.clock.setFixedTime(new Date(vp.at));
      await page.goto(server.url, { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(400);
      if (vp.hi || vp.width === 1280) {
        await page.evaluate(async () => {
          for (let y = 0; y < document.documentElement.scrollHeight; y += 500) {
            scrollTo(0, y);
            await new Promise((r) =>
              requestAnimationFrame(() => requestAnimationFrame(r)),
            );
          }
          scrollTo(0, 0);
        });
        await page.waitForTimeout(300);
      }
      if (vp.width === 1280)
        await writeFile(
          `${OUT}/${tag}-desk-${n}.png`,
          await page.screenshot({ type: "png", fullPage: true }),
        );
      if (vp.hi) {
        await page.addStyleTag({ content: ".zz{visibility:hidden!important}" });
        await page.evaluate(() => {
          for (const e of document.querySelectorAll("body *"))
            if (getComputedStyle(e).position === "fixed") e.classList.add("zz");
        });
        console.log(
          "map",
          n,
          JSON.stringify(
            await page.evaluate(() =>
              [...document.querySelectorAll("section,footer,a,h2,address")].map(
                (e) => {
                  const r = e.getBoundingClientRect();
                  return [
                    e.tagName,
                    (e.textContent || "")
                      .replace(/\s+/g, " ")
                      .trim()
                      .slice(0, 34),
                    Math.round(r.x),
                    Math.round(r.y),
                    Math.round(r.width),
                    Math.round(r.height),
                  ];
                },
              ),
            ),
          ),
        );
        const png = await page.screenshot({
          type: "png",
          clip: {
            x: 0,
            y: 0,
            width: 390,
            height: Math.min(
              9000,
              await page.evaluate(() => document.documentElement.scrollHeight),
            ),
          },
          fullPage: true,
        });
        const bb = await page.evaluate(() => {
          const els = [...document.querySelectorAll("main a, a")].filter((a) =>
            /WhatsApp/.test(a.textContent),
          );
          const r = els
            .map((a) => a.getBoundingClientRect())
            .filter((r) => r.top > 100)[0];
          return r && { x: r.x, y: r.y, w: r.width, h: r.height };
        });
        console.log("bbox", tag, n, JSON.stringify(bb));
        await writeFile(
          `${OUT}/${tag}-${vp.nome === "noite" ? n++ : n}-${vp.nome}.png`,
          png,
        );
      } else {
        const h = await page.evaluate(
          () => document.documentElement.scrollHeight,
        );
        shots.push({
          width: vp.width,
          png: await page.screenshot({
            type: "png",
            fullPage: true,
            clip: { x: 0, y: 0, width: vp.width, height: Math.min(h, 3000) },
          }),
        });
      }
      await ctx.close();
    }
  } finally {
    await server.close();
  }
  return shots;
};

const { draftOf } = await import(J + "/dist/blind-test/businesses.js");
const V = { livre: [], cereja: ["#9B1B3A"], cacau: ["#5B2A1E", "#E8B4A6"] };
const key = process.argv[2] ?? "livre";
const F = new URL("doce-lar", import.meta.url).pathname;
const dia = ["mon", "tue", "wed", "thu", "fri"];
const item = {
  family: "food",
  category: "confeitaria",
  name: "Doce Lar",
  city: "Pouso Alegre",
  state: "MG",
  district: "São Geraldo",
  street: "Rua Comendador José Garcia",
  number: "410",
  description:
    "Bolos, tortas e doces feitos à mão para o seu aniversário, o café da tarde e a mesa da festa.",
  services: [
    [
      "Bolos de aniversário",
      "Red velvet, baunilha ou chocolate, com recheio à escolha.",
      "R$ 95,00 o quilo",
    ],
    ["Tortas inteiras", "Torta de canela, holandesa e de limão.", "R$ 120,00"],
    [
      "Bolinhos individuais",
      "Massa de laranja com calda e mirtilo.",
      "R$ 14,00",
    ],
    ["Macarons", "Framboesa, pistache, baunilha e chocolate.", "R$ 6,00 cada"],
  ],
  faq: [
    [
      "Com quanto tempo preciso encomendar?",
      "Com pelo menos 5 dias para bolos e 7 dias para doces de festa.",
    ],
    ["Vocês entregam?", "Sim, em Pouso Alegre. O valor depende do bairro."],
  ],
  feelings: ["acolhedor", "elegante"],
  brandColors: V[key],
  whatsapp: "5535988887777",
  hours: [
    [dia, "09:00", "18:00"],
    [["sat"], "09:00", "14:00"],
  ],
};
const alts = [
  "Bolinhos com calda branca e mirtilos",
  "Bolo red velvet inteiro",
  "Torta com paus de canela",
  "Barrinhas com cobertura e confeitos",
  "Macarons coloridos em potes",
  "Mil-folhas com framboesa e figo",
];
{
  tag = key + (process.argv[3] ?? "1");
  n = 0;
  const store = new MemoryStore();
  const env = { AI_MODE: "simulated" };
  const deps = {
    store,
    ai: ai.aiProviderFromEnv(env, {
      registry: store.registry,
      usage: store.usage,
      cache: store.cache,
    }),
    agent: rev.reviewerAgentFromEnv(env),
    previews: { base: () => "/", upload: async () => {} },
    screenshot: shoot,
  };
  const siteId = `0000000${process.argv[3] ?? "1"}-1111-4111-8111-111111111111`;
  const files = (await readdir(F)).sort();
  const photos = [];
  for (const [i, file] of files.entries()) {
    const id = randomUUID();
    store.assets.set(id, {
      record: {
        id,
        bucket: "site-uploads",
        storagePath: `s/${siteId}/${file}`,
        kind: "image",
      },
      data: await readFile(join(F, file)),
    });
    photos.push({
      assetId: id,
      alt: alts[i],
      use: i === 0 ? "hero" : i === 5 ? "sobre" : "galeria",
    });
  }
  store.sites.set(siteId, {
    id: siteId,
    ownerId: "x",
    status: "generating_directions",
    round: 0,
    subdomain: "doce-lar",
    approvedDirection: null,
    previewToken: null,
    draft: draftOf(item, photos),
    config: null,
  });
  store.enqueue(siteId, "directions");
  const job = await store.claimJob(JOB_KINDS);
  console.log(
    key,
    await runJob(deps, job),
    store.directions
      .map((d) => d.direction + ":" + d.identity.personality)
      .join(" "),
  );
}
await browser.close();

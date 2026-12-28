// Records a site being scrolled by hand, frame by frame, with its own animations.
//   node gravar-site.cjs <site folder> <out folder> [every nth frame]
// The clock of every CSS animation and transition is set by hand, so each frame is exact. Four
// browsers walk the same take and each one photographs its own quarter.
const { chromium } = require("playwright");
const { mkdirSync } = require("node:fs");

const [site, out, every = "1"] = process.argv.slice(2);
const FPS = 30;
const TOTAL = 34 * FPS;
const N = Number(every);

// Trackpad pushes: [second, pixels]. Each one glides and slows down by itself.
// The site animates what enters from the bottom, so those stretches get short, close pushes.
const pushes = [
  [3.3, 150], [4.0, 140], [4.8, 150], [5.7, 150], [6.6, 150], [7.5, 140], // rows from the left
  [8.6, 130], [9.5, 130], [10.4, 120], // "Cardápio", letter by letter
  [11.6, 210], [12.4, 200], // photo
  [13.6, 130], [14.3, 120], // moving strip
  [15.6, 120], [16.4, 120], [17.3, 120], [18.2, 100], // underline and cards
  [19.1, 170], [19.9, 150], [20.7, 130], [21.6, 120], // words light up
  [22.8, 150], [23.6, 140], [24.4, 140], [25.2, 110], // questions from the right
  [28.0, 260], [28.6, 250], [29.3, 230], [30.0, 200], // contact
];
const scroll = (t) =>
  pushes.reduce((y, [t0, d]) => {
    const u = Math.max(0, t - t0) * 3.6;
    return y + d * (1 - (1 + u) * Math.exp(-u));
  }, 0);

// Pointer: [start, end, x, y].
const path = [
  [0, 0, 760, 610], [1.3, 2.1, 168, 452], [2.75, 3.4, 690, 430], [5.5, 6.3, 590, 400],
  [12.9, 13.6, 1070, 540], [14.2, 14.9, 470, 640], [18.4, 19.2, 640, 600], [25.9, 26.7, 880, 290],
  [27.7, 28.4, 640, 430], [30.6, 31.4, 156, 0],
];
const ease = (u) => u * u * u * (u * (u * 6 - 15) + 10);
const pointer = (t, lastY) => {
  let [, , x, y] = path[0];
  for (const [a, b, px, py0] of path.slice(1)) {
    const py = py0 || lastY;
    const k = ease(Math.min(1, Math.max(0, (t - a) / (b - a))));
    // A hand moves in a slight arc.
    x += (px - x) * k;
    y += (py - y) * k + Math.sin(k * Math.PI) * -14 * (k < 1 ? 1 : 0);
  }
  return [x + Math.sin(t * 1.7) * 0.6, y + Math.cos(t * 1.3) * 0.6];
};
const CLICK = 26.9;

(async () => {
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const workers = 4;
  await Promise.all(
    Array.from({ length: workers }, async (_, w) => {
      const page = await browser.newPage({ viewport: { width: 1200, height: 750 }, deviceScaleFactor: 1.6 });
      await page.goto(`file://${site}/index.html`);
      await page.evaluate(async () => {
        for (const i of document.images) i.loading = "eager";
        await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
        await document.fonts.ready;
        const c = document.createElement("div");
        c.id = "cursor";
        c.style.cssText = "position:fixed;left:0;top:0;z-index:99999;pointer-events:none;width:30px;height:30px";
        document.body.append(c);
        const seta = '<svg width="30" height="30" viewBox="0 0 20 20"><path d="M3 1.5v14l3.6-3.3 2.3 5.3 2.5-1.1-2.3-5.1 4.9-.4z" fill="#111" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/></svg>';
        const mao = '<svg width="32" height="32" viewBox="0 0 24 24"><path d="M8.4 21.5c-1-1.8-3.6-4.6-4.6-6.3-.7-1.3.9-2.4 2-1.4l1.9 1.8V4.3c0-1.9 2.7-1.9 2.7 0v5.4c0-1.6 2.6-1.6 2.6.1v.6c.1-1.5 2.5-1.4 2.5.2v.8c.2-1.2 2.3-1 2.3.5v4.4c0 2-.9 3.4-1.4 5.2z" fill="#fff" stroke="#111" stroke-width="1.3" stroke-linejoin="round"/></svg>';
        const born = new Map();
        window.__frame = (ms) => {
          for (const a of document.getAnimations()) {
            if (a.timeline !== document.timeline) continue;
            if (!born.has(a)) {
              a.pause();
              born.set(a, ms);
            }
            const end = a.effect.getComputedTiming().endTime;
            const now = ms - born.get(a);
            if (now >= end) a.finish();
            else a.currentTime = now;
          }
        };
        window.__pointer = (x, y) => {
          const over = document.elementFromPoint(x, y)?.closest("a,summary,button");
          c.innerHTML = over ? mao : seta;
          c.style.transform = over ? `translate(${x - 12}px,${y - 4}px)` : `translate(${x - 4}px,${y - 2}px)`;
        };
      });
      let lastY = 430;
      for (let f = 0; f < TOTAL; f++) {
        const t = f / FPS;
        await page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), scroll(t));
        if (t >= 30.5)
          lastY = await page.evaluate(() => {
            const r = document.querySelector(".visit .btn-main").getBoundingClientRect();
            return r.top + r.height / 2 + 4;
          });
        const [x, y] = pointer(t, lastY);
        await page.mouse.move(x, y);
        if (f === Math.round(CLICK * FPS)) await page.mouse.down();
        if (f === Math.round(CLICK * FPS) + 3) await page.mouse.up();
        await page.evaluate(([ms, px, py]) => {
          window.__frame(ms);
          window.__pointer(px, py);
        }, [t * 1000, x, y]);
        const mine = Math.floor((f * workers) / TOTAL) === w;
        if (mine && f % N === 0)
          await page.screenshot({ path: `${out}/${String(f).padStart(4, "0")}.jpg`, type: "jpeg", quality: 95 });
      }
    }),
  );
  await browser.close();
})();

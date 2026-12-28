import { describe, expect, it } from "vitest";
import { countVisit, visitOf } from "../src/visits";

const PHONE =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36";
const html = (status = 200) =>
  new Response(status === 304 ? null : "<h1>Oi</h1>", {
    status,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
const open = (headers: Record<string, string> = {}, init: RequestInit = {}) =>
  new Request("https://padaria.brotasites.com/", {
    ...init,
    headers: { "user-agent": PHONE, ...headers },
  });
const PLATFORM = "https://brotasites.com.br";

describe("visitOf", () => {
  it("counts a page opened from outside as a visit, and the next page only as a view", () => {
    expect(visitOf(open(), html(), PLATFORM)).toEqual({ visits: 1, views: 1 });
    expect(visitOf(open({ referer: "https://www.google.com/" }), html(304), PLATFORM)).toEqual({
      visits: 1,
      views: 1,
    });
    expect(
      visitOf(open({ referer: "https://padaria.brotasites.com/menu/" }), html(), PLATFORM),
    ).toEqual({ visits: 0, views: 1 });
  });

  it("leaves out files, errors, redirects and HEAD", () => {
    const image = new Response("x", { headers: { "content-type": "image/webp" } });
    expect(visitOf(open(), image, PLATFORM)).toBeNull();
    for (const status of [301, 404, 410, 503]) {
      expect(visitOf(open(), html(status), PLATFORM)).toBeNull();
    }
    expect(visitOf(open({}, { method: "HEAD" }), html(), PLATFORM)).toBeNull();
  });

  it("leaves out robots, link previews and pages loaded in advance", () => {
    for (const agent of [
      "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      "WhatsApp/2.23.20.0",
      "facebookexternalhit/1.1",
      "Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/140.0",
      "curl/8.5.0",
      "",
    ]) {
      expect(visitOf(open({ "user-agent": agent }), html(), PLATFORM)).toBeNull();
    }
    expect(visitOf(open({ "sec-purpose": "prefetch" }), html(), PLATFORM)).toBeNull();
    expect(visitOf(open({ "sec-fetch-dest": "empty" }), html(), PLATFORM)).toBeNull();
    // A phone whose brand ends in "bot" is a person's.
    expect(
      visitOf(open({ "user-agent": PHONE.replace("Pixel 8", "CUBOT X30") }), html(), PLATFORM),
    ).not.toBeNull();
  });

  it("leaves out whoever comes from the platform or the team's panel", () => {
    for (const referer of ["https://brotasites.com.br/", "https://admin.brotasites.com.br/"]) {
      expect(visitOf(open({ referer }), html(), PLATFORM)).toBeNull();
    }
    expect(visitOf(open({ referer: "not a url" }), html(), undefined)).toEqual({
      visits: 1,
      views: 1,
    });
  });
});

describe("countVisit", () => {
  const at = new Date("2027-01-02T01:30:00Z"); // 22:30 of the 1st in São Paulo

  it("writes the site, the day in São Paulo and two numbers, and nothing about the person", () => {
    const points: unknown[] = [];
    const env = {
      VISITS: { writeDataPoint: (point: unknown) => points.push(point) },
      PLATFORM_URL: PLATFORM,
    } as unknown as Parameters<typeof countVisit>[2];
    countVisit(open({ "cf-connecting-ip": "203.0.113.9" }), html(), env, "padaria", at);
    expect(points).toEqual([{ indexes: ["padaria"], blobs: ["2027-01-01"], doubles: [1, 1] }]);
  });

  it("never breaks the site: no dataset, or one that throws", () => {
    countVisit(open(), html(), {}, "padaria", at);
    const broken = {
      VISITS: {
        writeDataPoint: () => {
          throw new Error("down");
        },
      },
    } as unknown as Parameters<typeof countVisit>[2];
    expect(() => countVisit(open(), html(), broken, "padaria", at)).not.toThrow();
  });
});

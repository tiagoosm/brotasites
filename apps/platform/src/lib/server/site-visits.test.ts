import { describe, expect, it } from "vitest";
import { readSiteVisits, syncSiteVisits } from "./site-visits";

const env = { CLOUDFLARE_ACCOUNT_ID: "acc", CLOUDFLARE_ANALYTICS_API_TOKEN: "tok" };
const answer = (data: unknown[], status = 200) =>
  (async () => new Response(JSON.stringify({ data }), { status })) as unknown as typeof fetch;

describe("readSiteVisits", () => {
  it("reads whole days only: the oldest day of the window is cut and left out", async () => {
    const rows = await readSiteVisits(
      env,
      "2027-01-10",
      answer([
        { subdomain: "padaria", visit_day: "2027-01-10", visits: "3", views: "5" },
        { subdomain: "padaria", visit_day: "2027-01-04", visits: 1, views: 1 },
        { subdomain: "padaria", visit_day: "2027-01-03", visits: 9, views: 9 },
        { subdomain: "padaria", visit_day: "x", visits: 9, views: 9 },
      ]),
    );
    expect(rows).toEqual([
      { subdomain: "padaria", day: "2027-01-10", visits: 3, views: 5 },
      { subdomain: "padaria", day: "2027-01-04", visits: 1, views: 1 },
    ]);
  });

  it("fails out loud when Cloudflare refuses", async () => {
    await expect(readSiteVisits(env, "2027-01-10", answer([], 403))).rejects.toThrow("http_403");
  });
});

describe("syncSiteVisits", () => {
  const db = (error: { message: string } | null = null) => {
    const saved: unknown[] = [];
    return {
      saved,
      rpc: async (_: string, args?: Record<string, unknown>) => {
        saved.push(args);
        return { data: 1, error };
      },
    };
  };
  const one = [{ subdomain: "padaria", visit_day: "2027-01-10", visits: 1, views: 1 }];

  it("says whether the numbers are current", async () => {
    const fine = db();
    expect(await syncSiteVisits(fine, env, "2027-01-10", answer(one))).toBe("ok");
    expect(fine.saved).toHaveLength(1);
    expect(await syncSiteVisits(db(), {}, "2027-01-10", answer(one))).toBe("not_configured");
    expect(await syncSiteVisits(db(), env, "2027-01-10", answer([], 500))).toBe("unreadable");
    expect(await syncSiteVisits(db({ message: "x" }), env, "2027-01-10", answer(one))).toBe(
      "unreadable",
    );
  });
});

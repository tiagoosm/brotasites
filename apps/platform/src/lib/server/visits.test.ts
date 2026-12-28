import { describe, expect, it } from "vitest";
import { recordVisit, visitorCode } from "./visits";

const AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0";
const visit = (over: Partial<Parameters<typeof recordVisit>[1]> = {}) => ({
  path: "/",
  referrer: "",
  source: null,
  campaign: null,
  ip: "203.0.113.9",
  userAgent: AGENT,
  ownHosts: ["brotasites.com.br"],
  today: "2027-01-01",
  ...over,
});

function store(day = "2027-01-01") {
  const calls: Array<{ name: string; args: Record<string, unknown> | undefined }> = [];
  return {
    calls,
    rpc: async (name: string, args?: Record<string, unknown>) => {
      calls.push({ name, args });
      return {
        data: name === "server_visit_salt" ? { day, salt: "s".repeat(64) } : true,
        error: null,
      };
    },
  };
}

describe("visitorCode", () => {
  it("changes with the day's secret, so nobody is followed to the next day", () => {
    const today = visitorCode("secret-1", "203.0.113.9", AGENT);
    expect(today).toMatch(/^[0-9a-f]{64}$/);
    expect(visitorCode("secret-1", "203.0.113.9", AGENT)).toBe(today);
    expect(visitorCode("secret-2", "203.0.113.9", AGENT)).not.toBe(today);
  });
});

describe("recordVisit", () => {
  it("sends codes and labels, never the IP address nor the browser", async () => {
    const db = store();
    await recordVisit(db, visit({ campaign: "Natal" }));
    const sent = db.calls.find((call) => call.name === "server_count_visit");
    expect(sent?.args).toMatchObject({
      p_day: "2027-01-01",
      p_page: "/",
      p_source: "Direto",
      p_campaign: "natal",
      p_device: "Computador",
    });
    expect(JSON.stringify(db.calls)).not.toContain("203.0.113.9");
    expect(JSON.stringify(db.calls)).not.toContain("Mozilla");
  });

  it("asks for the secret once a day", async () => {
    const first = store("2027-02-01");
    await recordVisit(first, visit({ today: "2027-02-01" }));
    await recordVisit(first, visit({ today: "2027-02-01" }));
    expect(first.calls.filter((call) => call.name === "server_visit_salt")).toHaveLength(1);
    const next = store("2027-02-02");
    await recordVisit(next, visit({ today: "2027-02-02" }));
    expect(next.calls.filter((call) => call.name === "server_visit_salt")).toHaveLength(1);
  });

  it("does not touch the database for robots and unknown pages", async () => {
    const db = store();
    await recordVisit(db, visit({ userAgent: "Googlebot/2.1" }));
    await recordVisit(db, visit({ path: "/admin" }));
    expect(db.calls).toEqual([]);
  });
});

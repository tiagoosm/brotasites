import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { supabaseStore } from "../src/supabase-store.js";

// What the jobs ask before publishing: a site paid for, or published by the team's courtesy (E67).

type Answer = { data: unknown; error: { message: string; code?: string } | null };

function store(tables: Record<string, Answer>) {
  const db = {
    from: (table: string) => {
      const answer = Promise.resolve(tables[table] ?? { data: [], error: null });
      const query = Object.assign(answer, { select: () => query, eq: () => query });
      return query;
    },
  };
  return supabaseStore(db as unknown as SupabaseClient);
}
const rows = (...data: unknown[]): Answer => ({ data, error: null });

describe("hasPaidPublish", () => {
  it("is true for a payment and for a courtesy, and false without either", async () => {
    expect(await store({ payments: rows({ id: "p" }) }).hasPaidPublish("s")).toBe(true);
    expect(await store({ site_courtesies: rows({ site_id: "s" }) }).hasPaidPublish("s")).toBe(true);
    expect(await store({}).hasPaidPublish("s")).toBe(false);
  });

  it("goes by the payment alone before the courtesies exist in the database", async () => {
    const missing: Answer = { data: null, error: { message: "no table", code: "PGRST205" } };
    expect(await store({ site_courtesies: missing }).hasPaidPublish("s")).toBe(false);
  });

  it("fails, so the job runs again, when the courtesies cannot be read", async () => {
    const down: Answer = { data: null, error: { message: "timeout", code: "57014" } };
    await expect(store({ site_courtesies: down }).hasPaidPublish("s")).rejects.toThrow();
  });
});

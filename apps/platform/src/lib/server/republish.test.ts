import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { republishSite } from "./republish";

// E51: a live site is built again for its new main address; nothing else is touched.

function fakeDb(status: string | null) {
  const inserted: unknown[] = [];
  const db = {
    from: (table: string) =>
      table === "sites"
        ? {
            select: () => ({
              eq: () => ({ maybeSingle: async () => ({ data: status ? { status } : null }) }),
            }),
          }
        : {
            insert: (row: unknown) => {
              inserted.push(row);
              return {
                select: () => ({ single: async () => ({ data: { id: "j1" }, error: null }) }),
              };
            },
          },
  };
  return { db: db as unknown as SupabaseClient, inserted };
}

describe("republishSite (E51)", () => {
  it("queues a publish job marked republish for a site on the air", async () => {
    const { db, inserted } = fakeDb("live");
    expect(await republishSite(db, "s1")).toBe(true);
    expect(inserted).toEqual([{ site_id: "s1", kind: "publish", payload: { republish: true } }]);
  });

  it("does nothing for a site that is not on the air, and never throws", async () => {
    for (const status of ["offline", "suspended", "awaiting_approval", null]) {
      const { db, inserted } = fakeDb(status);
      expect(await republishSite(db, "s1")).toBe(false);
      expect(inserted).toEqual([]);
    }
    expect(await republishSite({} as SupabaseClient, "s1")).toBe(false);
  });
});

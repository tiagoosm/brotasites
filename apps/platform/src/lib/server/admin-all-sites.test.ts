import { describe, expect, it } from "vitest";
import { loadAllSites } from "./admin-all-sites";

// The list of every site, over a small fake of the query builder: it keeps the filters each read
// was given and answers by table.

type Answer = { data?: unknown[]; count?: number; error?: unknown };
interface Read {
  table: string;
  filters: string[];
  head: boolean;
}

function fakeDb(answer: (read: Read) => Answer) {
  const reads: Read[] = [];
  const from = (table: string) => {
    const read: Read = { table, filters: [], head: false };
    reads.push(read);
    const chain: Record<string, unknown> = {
      select: (_columns: string, options?: { head?: boolean }) => {
        read.head = Boolean(options?.head);
        return chain;
      },
      // biome-ignore lint/suspicious/noThenProperty: the real query builder is thenable too
      then: (done: (value: unknown) => unknown) =>
        Promise.resolve({ data: null, count: null, error: null, ...answer(read) }).then(done),
    };
    for (const name of ["eq", "neq", "or", "ilike", "order", "range", "limit", "in"])
      chain[name] = (...args: unknown[]) => {
        read.filters.push(`${name} ${args.map((arg) => JSON.stringify(arg)).join(" ")}`);
        return chain;
      };
    return chain;
  };
  const auth = {
    admin: { getUserById: async () => ({ data: { user: { email: "ze@example.com" } } }) },
  };
  return { db: { from, auth } as never, reads };
}

const session = (rows: { userId: string }[] = [], error: unknown = null) =>
  ({ rpc: async () => ({ data: { rows, total: rows.length }, error }) }) as never;

const draft = {
  id: "s1",
  owner_id: "u1",
  subdomain: null,
  status: "draft",
  offline_by: null,
  delete_after: null,
  status_changed_at: null,
  updated_at: "2026-12-28T10:00:00Z",
  site_configs: { name: "Padaria do Zé" },
  payments: [],
};
const everything = (read: Read): Answer => {
  if (read.table !== "sites") return { data: [] };
  if (!read.head) return { data: [draft], count: 1 };
  return { count: read.filters.some((filter) => filter.includes('"draft"')) ? 1 : 0 };
};
const ask = { q: "", status: "", page: 0 };

describe("loadAllSites", () => {
  it("lists a draft, with its client and how long it has been there", async () => {
    const { db, reads } = fakeDb(everything);
    const result = await loadAllSites(db, session(), ask);
    expect(result.rows).toEqual([
      {
        id: "s1",
        name: "Padaria do Zé",
        ownerEmail: "ze@example.com",
        status: "draft",
        offlineBy: null,
        deleteAfter: null,
        since: "2026-12-28T10:00:00Z",
        sinceEstimated: true,
        plan: null,
        refunded: false,
        subdomain: null,
        domain: null,
        updatedAt: "2026-12-28T10:00:00Z",
      },
    ]);
    expect(result.counts).toEqual({ draft: 1 });
    expect(result.all).toBe(1);
    // Nothing narrows the list: a site that was never published is in it.
    expect(reads.find((read) => read.table === "sites" && !read.head)?.filters).not.toContainEqual(
      expect.stringContaining("published_at"),
    );
  });

  it("a read that fails is an error, never an empty list", async () => {
    for (const broken of ["list", "count"]) {
      const { db } = fakeDb((read) =>
        read.table === "sites" && read.head === (broken === "count")
          ? { error: { code: "42703" } }
          : everything(read),
      );
      await expect(loadAllSites(db, session(), ask), broken).rejects.toThrow(/42703/);
    }
  });

  it("a search that could not look everywhere is an error too", async () => {
    const { db } = fakeDb(everything);
    const down = session([], { code: "XX000" });
    await expect(loadAllSites(db, down, { ...ask, q: "padaria" })).rejects.toThrow(/XX000/);
  });

  it("finds by the client's e-mail, and by name or address, in the list and in the counts", async () => {
    const { db, reads } = fakeDb((read) =>
      read.table === "site_configs" ? { data: [{ site_id: "s9" }] } : everything(read),
    );
    await loadAllSites(db, session([{ userId: "u1" }]), { ...ask, q: "padaria" });
    const scoped = reads.filter(
      (read) => read.table === "sites" && read.filters.some((filter) => filter.startsWith("or")),
    );
    expect(scoped.length).toBeGreaterThan(10);
    for (const read of scoped)
      expect(read.filters.join()).toContain(
        "id.in.(s9),owner_id.in.(u1),subdomain.ilike.%padaria%",
      );
  });

  it("nobody matches: no site, without reading them all", async () => {
    const { db, reads } = fakeDb(everything);
    const result = await loadAllSites(db, session(), { ...ask, q: "nada@aqui.com" });
    expect(result).toMatchObject({ rows: [], total: 0, all: 0, counts: {} });
    expect(reads.some((read) => read.table === "sites")).toBe(false);
  });
});

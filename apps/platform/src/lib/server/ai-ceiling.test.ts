import { describe, expect, it, vi } from "vitest";
import { aiCeilingNotice } from "./ai-ceiling";

const db = (answer: unknown) => ({ rpc: vi.fn(async () => answer) }) as never;

describe("aiCeilingNotice", () => {
  it("says why and when it opens, with no value in dollars", async () => {
    const closed = { open: false, spentUsd: 10.4, limitUsd: 10, opensAt: "2027-01-10T15:00:00Z" };
    const notice = await aiCeilingNotice(db({ data: closed, error: null }), "a", "s");
    // The day after the hour it opens: open for the whole of the day the client reads.
    expect(notice).toBe(
      "Você usou todo o limite de criação com IA deste mês. Ele volta em 11/01. Enquanto isso, você pode ver, editar e publicar o que já criou.",
    );
    expect(notice).not.toMatch(/US\$|10,4/);
  });

  it("lets an account under the ceiling go on, and never blocks when it cannot be read", async () => {
    const open = { data: { open: true, opensAt: null }, error: null };
    expect(await aiCeilingNotice(db(open), "a", "s")).toBeNull();
    const failed = { data: null, error: { message: "down" } };
    expect(await aiCeilingNotice(db(failed), "a", "s")).toBeNull();
  });
});

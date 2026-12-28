import { describe, expect, it } from "vitest";
import { paidPlan, searchScope, statusCounts } from "./all-sites";

describe("searchScope", () => {
  it("reads a whole address as the site's own name", () => {
    expect(searchScope("https://Padaria-do-Ze.brotasites.com/contato")).toEqual({
      term: "padaria-do-ze.brotasites.com",
      address: "%padaria-do-ze%",
    });
  });

  it("an e-mail is never looked for among the addresses", () => {
    expect(searchScope("ze@padaria.com.br")).toEqual({ term: "ze@padaria.com.br", address: null });
  });

  it("a name with spaces is a name, not an address", () => {
    expect(searchScope(" Padaria do Zé ")).toEqual({ term: "padaria do zé", address: null });
  });

  it("nothing useful to look for", () => {
    expect(searchScope("a")).toBeNull();
    expect(searchScope("%,(")).toBeNull();
  });
});

describe("paidPlan", () => {
  it("comes from the publishing payment, refunded or not, never from one still open", () => {
    const publish = (status: string, plan = "premium") => ({ purpose: "publish", status, plan });
    expect(paidPlan([publish("pending"), publish("paid", "essencial")])).toEqual({
      plan: "essencial",
      refunded: false,
    });
    expect(paidPlan([publish("refunded")])).toEqual({ plan: "premium", refunded: true });
    expect(paidPlan([publish("pending")])).toBeNull();
    expect(paidPlan([{ purpose: "renewal", status: "paid", plan: "completo" }])).toBeNull();
    expect(paidPlan(null)).toBeNull();
  });
});

describe("statusCounts", () => {
  it("lists only the statuses with sites, in the order a site goes through them", () => {
    expect(
      statusCounts({ live: 1, draft: 4, building: 0, awaiting_approval: 2 }).map(
        ({ label, count }) => `${label} ${count}`,
      ),
    ).toEqual(["Rascunho 4", "Aguardando o cliente 2", "No ar 1"]);
  });
});

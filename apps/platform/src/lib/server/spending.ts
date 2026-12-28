import type { SupabaseClient } from "@supabase/supabase-js";
import { limits } from "@/config/limits";
import {
  type FixedCost,
  monthEdges,
  type SpendingAnswer,
  type SpendingInput,
  spendingOf,
} from "@/lib/admin/spending";
import { spDay } from "@/lib/admin/trends";
import { stripeLive } from "@/lib/payments/stripe-env";
import { stripeClient } from "./stripe";
import { supabaseTrendSources } from "./trends";

// The rows behind the month's spending (Custos). The AI's numbers and the typed costs come from
// admin_spending(); the rest is read here, each source on its own: one that fails is named and
// left empty, never counted as zero.

export interface SpendingRow {
  today: string;
  ai: SpendingInput["ai"];
  fixedCosts: FixedCost[];
}

interface Paid {
  at: string;
  cents: number;
}
interface Fee {
  at: string;
  /** In the currency's smallest unit. */
  fee: number;
  currency: string;
}

export interface SpendingReaders {
  usage(firstDay: string): Promise<SpendingInput["usage"]>;
  payments(since: string): Promise<Paid[]>;
  refunds(since: string): Promise<Paid[]>;
  /** Null when payments are not live. */
  fees(since: string): Promise<Fee[] | null>;
}

const within = (at: string, first: string, last: string) => {
  const day = spDay(at);
  return day >= first && day <= last;
};

/** The fees in reais, São Paulo days, both ends included. */
export function feesBetween(rows: Fee[], first: string, last: string): number {
  return (
    rows
      .filter((row) => row.currency === "brl" && within(row.at, first, last))
      .reduce((sum, row) => sum + row.fee, 0) / 100
  );
}

export async function loadSpending(
  row: SpendingRow,
  readers: SpendingReaders,
  options: { rate: number; live: boolean },
): Promise<SpendingAnswer & { unreadable: string[] }> {
  const edges = monthEdges(row.today);
  // A São Paulo day starts at 03:00 UTC; reading from the UTC midnight before is enough.
  const since = `${edges.previousFirst}T00:00:00Z`;
  const unreadable: string[] = [];
  async function read<T>(label: string, run: () => Promise<T>): Promise<T | null> {
    try {
      return await run();
    } catch {
      unreadable.push(label);
      return null;
    }
  }
  const usage = await read("custo dos serviços", () => readers.usage(edges.previousFirst));
  const money = await read("receita", async () => {
    const [payments, refunds] = await Promise.all([
      readers.payments(since),
      readers.refunds(since),
    ]);
    return { payments, refunds };
  });
  const fees = await read("taxas da Stripe", () => readers.fees(since));

  const net = (first: string, last: string) => {
    const sum = (rows: Paid[]) =>
      rows
        .filter((item) => within(item.at, first, last))
        .reduce((all, item) => all + item.cents, 0);
    return money ? (sum(money.payments) - sum(money.refunds)) / 100 : 0;
  };
  const answer = spendingOf({
    today: row.today,
    rate: options.rate,
    ai: row.ai,
    usage: usage ?? [],
    usageRead: usage !== null,
    fixed: row.fixedCosts,
    stripe: fees && {
      feesBrl: feesBetween(fees, edges.first, edges.today),
      previousFeesBrl: feesBetween(fees, edges.previousFirst, edges.previousSameDay),
    },
    revenue:
      money && (options.live || money.payments.length > 0)
        ? {
            netBrl: net(edges.first, edges.today),
            previousNetBrl: net(edges.previousFirst, edges.previousSameDay),
          }
        : null,
  });
  return { ...answer, unreadable };
}

/** Past this many entries the fees are left out instead of shown too low. */
const FEE_ROWS = 2000;

function readersFor(db: SupabaseClient): SpendingReaders {
  const sources = supabaseTrendSources(db);
  const whole = <T>(read: { rows: T[]; truncated: boolean }) => {
    if (read.truncated) throw new Error("too_many_rows");
    return read.rows;
  };
  return {
    usage: async (firstDay) => whole(await sources.serviceCosts(firstDay)),
    payments: async (since) => whole(await sources.payments(since)),
    refunds: async (since) => whole(await sources.refunds(since)),
    async fees(since) {
      const stripe = stripeLive() ? stripeClient() : null;
      if (!stripe) return null;
      const rows: Fee[] = [];
      const list = stripe.balanceTransactions.list(
        { created: { gte: Math.floor(Date.parse(since) / 1000) }, limit: 100 },
        { timeout: 8000, maxNetworkRetries: 0 },
      );
      for await (const item of list) {
        if (rows.length >= FEE_ROWS) throw new Error("too_many_rows");
        rows.push({
          at: new Date(item.created * 1000).toISOString(),
          fee: item.fee,
          currency: item.currency,
        });
      }
      return rows;
    },
  };
}

export function spendingFromDb(db: SupabaseClient, row: SpendingRow) {
  return loadSpending(row, readersFor(db), { rate: limits.usdToBrl.rate, live: stripeLive() });
}

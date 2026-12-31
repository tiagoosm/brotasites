import type { AiTask, ModelTask } from "./model.js";
import type { Usage } from "./prices.js";

// Spending guards (docs/ai-and-reviewer.md, AI security): AI rounds per site and per account
// per day, and a ceiling per account every 30 days. Past a limit the AI is not called; the cost of
// every round is recorded.
// In memory here; Supabase tables in E10 implement the same store.

export interface LimitsConfig {
  /** AI requests of one task per site per day (docs default: 20). */
  roundsPerSitePerDay: number;
  /** AI requests of one task per account per day, across its sites. */
  roundsPerAccountPerDay: number;
  /** What an account may spend every 30 days, in USD; each paid site adds the same again. */
  maxPerAccountUsd: number;
}

export const defaultLimits: LimitsConfig = {
  roundsPerSitePerDay: 20,
  roundsPerAccountPerDay: 40,
  maxPerAccountUsd: 10,
};

/**
 * What each model call is for, in the cost log. E56: the model tasks; "review" and "rewrite"
 * only on rows written before it (copy redone with notes is now "repair", the reviewer agent
 * "critic_final").
 */
export type MeteredTask = ModelTask | "review" | "rewrite";

/** One model call, as the cost log keeps it: no prompt and no answer. */
export interface ModelCall {
  task: MeteredTask;
  model: string;
  usage: Usage;
  costUsd: number;
  siteId?: string;
  accountId?: string;
}

export interface AccountBalance {
  open: boolean;
  /** When the ceiling opens again; null while it is open. */
  opensAt: Date | null;
  /** The team's own account (E67): no ceiling and no rounds counted. Its cost is still recorded. */
  unlimited?: boolean;
}

export interface UsageStore {
  /** Adds one round and returns the new count for that key. */
  countRound(key: string): Promise<number>;
  rounds(key: string): Promise<number>;
  /** Adds to the day's spend and returns the new total. */
  addSpend(day: string, usd: number): Promise<number>;
  /** Where the account stands against its ceiling; a paid site is always open. */
  accountBalance(caller: Caller, limitUsd: number): Promise<AccountBalance>;
  /** Keeps one model call in the cost log (Supabase: ai_calls). Optional: memory stores skip it. */
  logCall?(call: ModelCall): Promise<void>;
}

export class MemoryUsageStore implements UsageStore {
  private readonly counts = new Map<string, number>();
  private readonly spent = new Map<string, number>();
  /** Sites already paid for, set by tests. */
  readonly paidSites = new Set<string>();
  /** Accounts on the team, set by tests. */
  readonly teamAccounts = new Set<string>();
  /** The cost log, kept for tests. */
  readonly calls: ModelCall[] = [];

  async logCall(call: ModelCall): Promise<void> {
    this.calls.push(call);
  }

  async countRound(key: string): Promise<number> {
    const next = (this.counts.get(key) ?? 0) + 1;
    this.counts.set(key, next);
    return next;
  }
  async rounds(key: string): Promise<number> {
    return this.counts.get(key) ?? 0;
  }
  async addSpend(day: string, usd: number): Promise<number> {
    const next = (this.spent.get(day) ?? 0) + usd;
    this.spent.set(day, next);
    return next;
  }
  async accountBalance(caller: Caller, limitUsd: number): Promise<AccountBalance> {
    if (this.teamAccounts.has(caller.accountId)) {
      return { open: true, opensAt: null, unlimited: true };
    }
    const spent = this.calls
      .filter((call) => call.accountId === caller.accountId)
      .reduce((sum, call) => sum + call.costUsd, 0);
    const open = spent < limitUsd || this.paidSites.has(caller.siteId);
    return { open, opensAt: open ? null : new Date(Date.now() + 30 * 86_400_000) };
  }
}

/** Why the AI was skipped; shown in the admin (pt-BR). */
export class LimitReached extends Error {}

export interface Caller {
  siteId: string;
  accountId: string;
}

/** A job's longest run (SITE_JOB_MAX_DURATION): a site let in stays in that long. */
const ADMITTED_MS = 30 * 60_000;

/** The day in Brazil (America/Sao_Paulo), as YYYY-MM-DD. */
export function dayOf(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(date);
}

export class SpendingGuard {
  /** Sites let in by the ceiling, so a job under way is never cut short. */
  private readonly letIn = new Map<string, { at: number; unlimited: boolean }>();

  constructor(
    private readonly store: UsageStore,
    private readonly limits: LimitsConfig = defaultLimits,
    private readonly now: () => Date = () => new Date(),
    /** The cost log and the balance are best effort: a failure is reported and stops no site. */
    private readonly onLogError: (error: unknown) => void = (error) =>
      console.warn(
        `AI spending record failed: ${error instanceof Error ? error.message : String(error)}`,
      ),
  ) {}

  private keys(task: AiTask, caller: Caller) {
    const day = dayOf(this.now());
    return {
      day,
      site: `${day}|site|${caller.siteId}|${task}`,
      account: `${day}|account|${caller.accountId}|${task}`,
    };
  }

  /** Whether the account may still spend, and when it may again. */
  async balance(caller: Caller): Promise<AccountBalance> {
    const now = this.now().getTime();
    const before = this.letIn.get(caller.siteId);
    if (before && now - before.at < ADMITTED_MS) {
      return { open: true, opensAt: null, unlimited: before.unlimited };
    }
    let balance: AccountBalance;
    try {
      balance = await this.store.accountBalance(caller, this.limits.maxPerAccountUsd);
    } catch (error) {
      this.onLogError(error);
      return { open: true, opensAt: null };
    }
    if (balance.open) {
      this.letIn.set(caller.siteId, { at: now, unlimited: balance.unlimited === true });
    }
    return balance;
  }

  /** Throws LimitReached when this call would pass a limit; otherwise counts the round. */
  async admit(task: AiTask, caller: Caller): Promise<void> {
    const { site, account } = this.keys(task, caller);
    const balance = await this.balance(caller);
    if (!balance.open) {
      throw new LimitReached("O teto de IA da conta acabou; o motor trabalhou sozinho.");
    }
    if (balance.unlimited) return;
    if ((await this.store.rounds(site)) >= this.limits.roundsPerSitePerDay) {
      throw new LimitReached("Este site chegou ao limite de rodadas de IA de hoje.");
    }
    if ((await this.store.rounds(account)) >= this.limits.roundsPerAccountPerDay) {
      throw new LimitReached("Esta conta chegou ao limite de rodadas de IA de hoje.");
    }
    await this.store.countRound(site);
    await this.store.countRound(account);
  }

  /**
   * Records what a request cost. With the call's details, it also goes to the cost log: the one
   * place every model call is written, and what the account's ceiling counts.
   */
  async record(usd: number, call?: ModelCall): Promise<void> {
    if (call) await this.logCall(call);
    await this.store.addSpend(dayOf(this.now()), usd);
  }

  /**
   * Writes one call to the cost log, never throwing: measuring must not break a site's
   * generation. The reviewer's calls come here directly.
   */
  async logCall(call: ModelCall): Promise<void> {
    try {
      await this.store.logCall?.(call);
    } catch (error) {
      this.onLogError(error);
    }
  }
}

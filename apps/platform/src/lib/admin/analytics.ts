import { formSteps12 } from "@brotasites/schema/v1.2";
import { isPlanId, planOf } from "@/config/pricing";
import { type Bucket, buckets, sumBy, type TrendPeriod } from "@/lib/admin/trends";

// Panel step 4, "Análises": what admin_analytics answers, turned into what the page draws. Pure.
// Visits exist only since the counter was installed: before it a period is unknown (null), never
// zero. Accounts, sites and payments come from the database and have their whole history.

interface DayCount {
  day: string;
  count: number;
}
interface LabelCount {
  label: string;
  count: number;
}

export interface AnalyticsRow {
  visitsSince: string | null;
  visits: Array<{ day: string; views: number; visitors: number }>;
  labels: Array<{ kind: string; label: string; views: number; visitors: number }>;
  signUpVisitors: number;
  accounts: DayCount[];
  sites: DayCount[];
  funnel: Record<string, number>;
  categories: LabelCount[];
  cities: LabelCount[];
  plans: Array<{ plan: string; purpose: string; count: number; cents: number }>;
  siteVisitsSince: string | null;
  siteVisits: Array<{ day: string; visits: number; views: number }>;
  topSites: Array<{ siteId: string; name: string; visits: number; views: number }>;
}

export interface Ranked {
  label: string;
  visitors: number;
  views: number;
}

export interface AnalyticsView {
  period: TrendPeriod;
  buckets: Bucket[];
  visitsSince: string | null;
  visitors: Array<number | null>;
  views: Array<number | null>;
  pages: Ranked[];
  sources: Ranked[];
  campaigns: Ranked[];
  devices: Ranked[];
  /** Whether the funnel starts at the visit: only when the whole period was counted. */
  visitsInFunnel: boolean;
  funnel: Array<{ key: string; label: string; value: number }>;
  accounts: number[];
  sites: number[];
  categories: LabelCount[];
  cities: LabelCount[];
  plans: Array<{ plan: string; count: number; cents: number }>;
  renewals: { count: number; cents: number };
  siteVisitsSince: string | null;
  siteVisits: Array<number | null>;
  topSites: AnalyticsRow["topSites"];
}

const PAGE_NAMES: Record<string, string> = {
  "/": "Início",
  "/ajuda": "Ajuda",
  "/termos": "Termos",
  "/privacidade": "Privacidade",
  "/cadastro": "Criar conta",
  "/entrar": "Entrar",
  "/esqueci-senha": "Esqueci a senha",
  "/redefinir-senha": "Nova senha",
  "/conta": "Conta",
  "/criar": "Começar um site",
  "/meus-sites": "Meus sites",
  "/meus-sites/site": "Página de um site",
  "/meus-sites/pagamento": "Pagamento",
  "/meus-sites/publicar": "Publicar",
  ...Object.fromEntries(
    formSteps12.map((step) => [`/criar/${step.slug}`, `Formulário: ${step.title}`]),
  ),
};

const FUNNEL: Array<[string, string]> = [
  ["started", "Começaram o formulário"],
  ...formSteps12.map((step, index): [string, string] => [
    step.slug,
    `Passo ${index + 1} respondido: ${step.title}`,
  ]),
  ["directions", "Receberam os 3 visuais"],
  ["chosen", "Escolheram um visual"],
  ["built", "Site pronto"],
  ["paid", "Pagaram"],
  ["live", "Publicaram"],
];

/** The first day of the period: what the database is asked for. */
export function firstDayOf(period: TrendPeriod, today: string): string {
  return buckets(period, today)[0]?.first ?? today;
}

function counted(
  list: Bucket[],
  since: string | null,
  rows: Array<{ day: string; value: number }>,
): Array<number | null> {
  return sumBy(list, rows).map((value, index) =>
    since && (list[index]?.last ?? "") >= since ? value : null,
  );
}

export function analyticsOf(row: AnalyticsRow, period: TrendPeriod, today: string): AnalyticsView {
  const list = buckets(period, today);
  const first = list[0]?.first ?? today;
  const days = (rows: DayCount[]) =>
    sumBy(
      list,
      rows.map((item) => ({ day: item.day, value: item.count })),
    );
  const ranked = (kind: string): Ranked[] =>
    row.labels
      .filter((item) => item.kind === kind)
      .map(({ label, visitors, views }) => ({ label, visitors, views }));
  const visitsInFunnel = row.visitsSince !== null && row.visitsSince <= first;
  const total = (rows: Array<{ value: number }>) => rows.reduce((sum, item) => sum + item.value, 0);
  const visitorDays = row.visits.map((item) => ({ day: item.day, value: item.visitors }));
  const renewals = row.plans.filter((item) => item.purpose === "renewal");
  return {
    period,
    buckets: list,
    visitsSince: row.visitsSince,
    visitors: counted(list, row.visitsSince, visitorDays),
    views: counted(
      list,
      row.visitsSince,
      row.visits.map((item) => ({ day: item.day, value: item.views })),
    ),
    pages: ranked("page").map((item) => ({ ...item, label: PAGE_NAMES[item.label] ?? item.label })),
    sources: ranked("source"),
    campaigns: ranked("campaign"),
    devices: ranked("device"),
    visitsInFunnel,
    funnel: [
      ...(visitsInFunnel
        ? [
            { key: "visitors", label: "Visitaram a plataforma", value: total(visitorDays) },
            { key: "signup", label: "Abriram a tela de criar conta", value: row.signUpVisitors },
          ]
        : []),
      {
        key: "accounts",
        label: "Criaram a conta",
        value: row.accounts.reduce((sum, item) => sum + item.count, 0),
      },
      ...FUNNEL.map(([key, label]) => ({ key, label, value: Number(row.funnel[key] ?? 0) })),
    ],
    accounts: days(row.accounts),
    sites: days(row.sites),
    categories: row.categories,
    cities: row.cities,
    plans: row.plans
      .filter((item) => item.purpose === "publish")
      .map((item) => ({
        plan: isPlanId(item.plan) ? planOf(item.plan).name : item.plan,
        count: item.count,
        cents: item.cents,
      })),
    renewals: {
      count: renewals.reduce((sum, item) => sum + item.count, 0),
      cents: renewals.reduce((sum, item) => sum + item.cents, 0),
    },
    siteVisitsSince: row.siteVisitsSince,
    siteVisits: counted(
      list,
      row.siteVisitsSince,
      row.siteVisits.map((item) => ({ day: item.day, value: item.visits })),
    ),
    topSites: row.topSites,
  };
}

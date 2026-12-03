import { z } from "zod";
import { SEARCH_LIMIT, type SearchResult, searchTerm, teamStatusLabel } from "@/lib/admin/search";
import { adminErrors, requireAdmin } from "@/lib/server/admin";
import { json, refuse } from "@/lib/server/guard";

// The team's global search (E52, Ctrl/Cmd+K): sites by name or address, accounts by e-mail
// (the admin_accounts RPC, with the member's own session) and domains (managed orders and
// connected hosts). POST, so an e-mail typed here never lands in an address or an access log.
// A group that fails to read is left out and named; the others still answer.

const body = z.object({ q: z.string().max(200) }).strict();

export async function POST(request: Request) {
  const admin = await requireAdmin(request);
  if ("error" in admin) return admin.error;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return refuse(400, adminErrors.badRequest);
  const term = searchTerm(parsed.data.q);
  if (!term) return json({ results: [], unreadable: [] });
  const pattern = `%${term}%`;

  const sites = async (): Promise<SearchResult[]> => {
    const [byAddress, byName] = await Promise.all([
      admin.db
        .from("sites")
        .select("id, subdomain, status, site_configs(name:draft->business->>name)")
        .ilike("subdomain", pattern)
        .limit(SEARCH_LIMIT),
      admin.db
        .from("site_configs")
        .select("site_id, name:draft->business->>name, sites(subdomain, status)")
        .ilike("draft->business->>name", pattern)
        .limit(SEARCH_LIMIT),
    ]);
    if (byAddress.error) throw byAddress.error;
    if (byName.error) throw byName.error;
    const seen = new Map<string, SearchResult>();
    for (const row of byAddress.data ?? []) {
      const config = Array.isArray(row.site_configs) ? row.site_configs[0] : row.site_configs;
      const name = (config as { name?: string | null } | null)?.name;
      seen.set(row.id as string, {
        group: "site",
        id: row.id as string,
        title: name || (row.subdomain as string),
        detail: [row.subdomain, teamStatusLabel(row.status as string)].filter(Boolean).join(" · "),
        href: `/admin/sites/${row.id}`,
      });
    }
    for (const row of byName.data ?? []) {
      if (seen.has(row.site_id as string)) continue;
      const site = (Array.isArray(row.sites) ? row.sites[0] : row.sites) as {
        subdomain?: string | null;
        status?: string;
      } | null;
      seen.set(row.site_id as string, {
        group: "site",
        id: row.site_id as string,
        title: (row.name as string | null) || "Site sem nome",
        detail: [site?.subdomain, site?.status ? teamStatusLabel(site.status) : null]
          .filter(Boolean)
          .join(" · "),
        href: `/admin/sites/${row.site_id}`,
      });
    }
    return [...seen.values()].slice(0, SEARCH_LIMIT);
  };

  const accounts = async (): Promise<SearchResult[]> => {
    const { data, error } = await admin.session.rpc("admin_accounts", {
      p_query: term,
      p_filter: "",
      p_sort: "",
      p_limit: SEARCH_LIMIT,
      p_offset: 0,
    });
    if (error) throw error;
    const rows =
      (
        data as {
          rows?: { userId: string; email: string; name: string | null; paidSites: number }[];
        }
      )?.rows ?? [];
    return rows.map((row) => ({
      group: "account",
      id: row.userId,
      title: row.email,
      detail: [row.name, row.paidSites === 1 ? "1 site pago" : `${row.paidSites} sites pagos`]
        .filter(Boolean)
        .join(" · "),
      href: `/admin/contas/${row.userId}`,
    }));
  };

  const domains = async (): Promise<SearchResult[]> => {
    const [orders, hosts] = await Promise.all([
      admin.db
        .from("domain_orders")
        .select("id, domain, status, site_id")
        .ilike("domain", pattern)
        .limit(SEARCH_LIMIT),
      admin.db
        .from("site_domains")
        .select("id, host, status, site_id")
        .ilike("host", pattern)
        .neq("status", "removed")
        .limit(SEARCH_LIMIT),
    ]);
    if (orders.error) throw orders.error;
    if (hosts.error) throw hosts.error;
    return [
      ...(orders.data ?? []).map((row) => ({
        group: "domain" as const,
        id: `order-${row.id}`,
        title: row.domain as string,
        detail: "Domínio registrado por nós",
        href: "/admin/dominios",
      })),
      ...(hosts.data ?? []).map((row) => ({
        group: "domain" as const,
        id: `host-${row.id}`,
        title: row.host as string,
        detail: "Domínio do cliente, conectado",
        href: `/admin/sites/${row.site_id}`,
      })),
    ].slice(0, SEARCH_LIMIT);
  };

  const groups: [string, () => Promise<SearchResult[]>][] = [
    ["sites", sites],
    ["contas", accounts],
    ["domínios", domains],
  ];
  const settled = await Promise.allSettled(groups.map(([, read]) => read()));
  const results: SearchResult[] = [];
  const unreadable: string[] = [];
  settled.forEach((result, index) => {
    if (result.status === "fulfilled") results.push(...result.value);
    else {
      const label = groups[index]?.[0] ?? "um dos grupos";
      unreadable.push(label);
      // The code only, never the message or the term (it may be an e-mail).
      const code = (result.reason as { code?: string } | null)?.code ?? "unknown";
      console.error(`[admin/search] could not read "${label}": ${code}`);
    }
  });
  return json({ results, unreadable });
}

import type { Classification } from "@brotasites/ai/classify";
import { categorySnippet } from "@/lib/admin/category-snippet";
import { requireAdmin, teamRpcError } from "@/lib/server/admin";
import { json } from "@/lib/server/guard";

// E56, "Categorias pedidas" (docs/categories.md): what clients typed in "Não achei o meu",
// grouped, with how many asked, what the AI (or the search) understood and a draft catalog row
// for a pull request. Read only: the catalog changes only in code.

const PERIODS = { "7": 7, "30": 30, "90": 90 } as const;

interface Group {
  normalized: string;
  text: string;
  count: number;
  confirmed: number;
  confirmed_category: string | null;
  result: Classification | null;
  last_at: string;
}

export async function GET(request: Request) {
  const admin = await requireAdmin();
  if ("error" in admin) return admin.error;
  const asked = new URL(request.url).searchParams.get("dias") ?? "30";
  const days = PERIODS[asked as keyof typeof PERIODS] ?? 30;
  const { data, error } = await admin.session.rpc("admin_category_requests", { p_days: days });
  if (error) return teamRpcError(error.message);
  const groups = ((data ?? []) as Group[]).map((group) => ({
    text: group.text,
    count: group.count,
    confirmed: group.confirmed,
    confirmedCategory: group.confirmed_category,
    result: group.result,
    lastAt: group.last_at,
    snippet: categorySnippet(group.text, group.result, group.confirmed_category),
  }));
  return json({ days, groups });
}

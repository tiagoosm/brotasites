import type { AdminContext } from "@/lib/server/admin";

/**
 * E52: the owners' emails for a page of sites, one lookup per owner (at most one page). An owner
 * that cannot be read (deleted account, auth error) stays out of the map: the row shows "sem
 * dados" and hides "Contatar cliente".
 */
export async function ownerEmails(
  db: AdminContext["db"],
  ownerIds: (string | null | undefined)[],
): Promise<Map<string, string>> {
  const unique = [...new Set(ownerIds.filter((id): id is string => Boolean(id)))];
  const answers = await Promise.all(
    unique.map(async (id) => {
      try {
        const { data } = await db.auth.admin.getUserById(id);
        return [id, data.user?.email ?? null] as const;
      } catch {
        return [id, null] as const;
      }
    }),
  );
  return new Map(answers.filter((pair): pair is readonly [string, string] => Boolean(pair[1])));
}

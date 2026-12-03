import type { AdminContext } from "@/lib/server/admin";

const AT_ONCE = 10;

/**
 * E52: the owners' emails for a page of sites, at most AT_ONCE lookups at a time. A deleted
 * account leaves no email (the row says "sem dados"); a lookup that fails sets `failed`, so the
 * page names it instead of reading an auth outage as deleted accounts.
 */
export async function ownerEmails(
  db: AdminContext["db"],
  ownerIds: (string | null | undefined)[],
): Promise<{ emails: Map<string, string>; failed: boolean }> {
  const unique = [...new Set(ownerIds.filter((id): id is string => Boolean(id)))];
  const emails = new Map<string, string>();
  let failed = false;
  for (let start = 0; start < unique.length; start += AT_ONCE) {
    await Promise.all(
      unique.slice(start, start + AT_ONCE).map(async (id) => {
        try {
          const { data, error } = await db.auth.admin.getUserById(id);
          // A deleted account answers "not found" (404): that is no email, not a failure.
          if (error && (error as { status?: number }).status !== 404) failed = true;
          if (data?.user?.email) emails.set(id, data.user.email);
        } catch {
          failed = true;
        }
      }),
    );
  }
  return { emails, failed };
}

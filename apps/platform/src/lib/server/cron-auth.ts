import { timingSafeEqual } from "node:crypto";

/** Vercel Cron and the scheduled tasks send `Authorization: Bearer CRON_SECRET`; nobody else passes. */
export function cronAuthorized(
  header: string | null,
  secret: string | undefined = process.env.CRON_SECRET,
): boolean {
  if (!secret || !header) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

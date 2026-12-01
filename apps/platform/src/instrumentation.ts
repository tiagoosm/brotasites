// Runs once when the server starts (Next.js instrumentation). E51: with real registrations on
// (DOMAINS_REGISTRAR_MODE=live), the holder's data (DOMAIN_REGISTRANT_*) is checked here, so a
// wrong CNPJ or a missing address shows in the logs at once, by variable name only (never a
// value). The platform starts either way: managed domain orders just wait, and the team sees why.

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.DOMAINS_REGISTRAR_MODE !== "live") return;
  const { registrantFromEnv } = await import("@/lib/domains/registrant");
  const result = registrantFromEnv();
  if (!result.ok) {
    console.error(
      `Managed domains: invalid or missing holder data in ${result.invalid.join(", ")}. Registrations wait until fixed.`,
    );
  }
}

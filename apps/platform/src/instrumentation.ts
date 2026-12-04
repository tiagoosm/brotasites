// Runs once when the server starts (Next.js instrumentation). E51: with real registrations on
// (DOMAINS_REGISTRAR_MODE=live), the holder's data (DOMAIN_REGISTRANT_*) is checked here, so a
// wrong CNPJ or a missing address shows in the logs at once, by variable name only (never a
// value). The platform starts either way: managed domain orders just wait, and the team sees why.

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // E53: with Stripe on, its keys are checked at start, by variable name only.
  if (process.env.PAYMENTS_MODE === "stripe") {
    const { stripeEnv } = await import("@/lib/payments/stripe-env");
    const stripe = stripeEnv();
    if (!stripe.ok) {
      console.error(
        `Payments: invalid or missing ${stripe.invalid.join(", ")}. Checkout stays closed until fixed.`,
      );
    }
  }
  if (process.env.DOMAINS_REGISTRAR_MODE !== "live") return;
  const { registrantFromEnv } = await import("@/lib/domains/registrant");
  const result = registrantFromEnv();
  if (!result.ok) {
    console.error(
      `Managed domains: invalid or missing holder data in ${result.invalid.join(", ")}. Registrations wait until fixed.`,
    );
  }
}

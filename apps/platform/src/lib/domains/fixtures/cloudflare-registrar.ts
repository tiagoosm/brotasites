// Cloudflare Registrar answers in the shape of the official API schema
// (github.com/cloudflare/api-schemas, openapi.json, read on 2026-12-01), for the tests only.

const ok = <T>(result: T) => ({ success: true, errors: [], messages: [], result });

export const domainCheck = ok({
  domains: [
    {
      name: "padariadoze.com",
      registrable: true,
      tier: "standard",
      pricing: { currency: "USD", registration_cost: "10.44", renewal_cost: "10.44" },
    },
    { name: "google.com", registrable: false, reason: "domain_unavailable" },
    { name: "luxo.com", registrable: false, tier: "premium", reason: "domain_premium" },
    { name: "padariadoze.cc", registrable: false, reason: "extension_not_supported_via_api" },
  ],
});

export const workflowPending = ok({
  completed: false,
  state: "in_progress",
  links: { self: "/accounts/acc/registrar/registrations/padariadoze.com/registration-status" },
});

export const workflowSucceeded = ok({ completed: true, state: "succeeded" });

export const registrationActive = ok({
  domain_name: "padariadoze.com",
  status: "active",
  created_at: "2026-12-01T12:00:00Z",
  expires_at: "2027-12-01T12:00:00Z",
  auto_renew: false,
  locked: true,
  privacy_mode: "redaction",
});

export const notFound = {
  success: false,
  errors: [{ code: 10000, message: "not found" }],
  messages: [],
  result: null,
};

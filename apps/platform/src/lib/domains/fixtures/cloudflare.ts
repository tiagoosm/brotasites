// Answers in the shape of Cloudflare's official API schema (github.com/cloudflare/api-schemas,
// openapi.json, read on 2026-12-01): the same field names and enum values, invented ids. Used by
// the tests of zone-hosting.ts; nothing here ever reaches Cloudflare.

export const zoneCreated = {
  success: true,
  errors: [],
  messages: [],
  result: {
    id: "023e105f4ecef8ad9ca31a8372d0c353",
    name: "padariadoze.com.br",
    status: "pending",
    type: "full",
    paused: false,
    name_servers: ["bob.ns.cloudflare.com", "lola.ns.cloudflare.com"],
    original_name_servers: [],
    account: { id: "023e105f4ecef8ad9ca31a8372d0c353", name: "BrotaSites" },
    created_on: "2026-12-01T12:00:00Z",
    modified_on: "2026-12-01T12:00:00Z",
    activated_on: null,
  },
};

export const zoneActive = {
  ...zoneCreated,
  result: { ...zoneCreated.result, status: "active", activated_on: "2026-12-01T13:00:00Z" },
};

export const zoneExists = {
  success: false,
  errors: [{ code: 1061, message: "padariadoze.com.br already exists" }],
  messages: [],
  result: null,
};

export const zoneList = { success: true, errors: [], messages: [], result: [zoneCreated.result] };

export const workerDomain = (hostname: string) => ({
  success: true,
  errors: [],
  messages: [],
  result: {
    id: "dbe10b4bc17c295377eabd600e1787fd",
    hostname,
    service: "brotasites-sites",
    zone_id: zoneCreated.result.id,
    zone_name: "padariadoze.com.br",
    enabled: true,
    cert_id: "9a7806061c88ada191ed06f989cc3dac",
  },
});

export const sslVerification = (statuses: string[]) => ({
  success: true,
  errors: [],
  messages: [],
  result: statuses.map((certificate_status) => ({
    certificate_status,
    cert_pack_uuid: "a77f8bd7-3b47-46b4-a6f1-75cf98109948",
    signature: "ECDSAWithSHA256",
    validation_method: "txt",
    verification_status: certificate_status === "active",
  })),
});

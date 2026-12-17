import { createHmac, timingSafeEqual } from "node:crypto";
import type Stripe from "stripe";

// Stripe signs the exact bytes it sends (E53 PR 2). The route passes the raw body, read with
// request.text() before any parsing: a body parsed and serialized again no longer matches. Any
// failure (no header, another secret, a changed body, an old timestamp) is null, never a message.
export function verifyStripeEvent(
  stripe: Stripe,
  rawBody: string,
  signature: string | null,
  secret: string,
): Stripe.Event | null {
  if (!signature) return null;
  try {
    return stripe.webhooks.constructEvent(rawBody, signature, secret);
  } catch {
    return null;
  }
}

export type SignatureFailure = {
  reason: "no-header" | "malformed-header" | "stale-timestamp" | "no-match" | "sdk-refused";
  /** Seconds between the header's timestamp and now (null without a timestamp). */
  ageSeconds: number | null;
  /** How many v1 signatures the header carries (two while a rolled secret overlaps). */
  v1Count: number;
  bodyBytes: number;
  /** The unverified body's own livemode flag: tells a test event from a live one. */
  bodyLivemode: boolean | null;
};

const TOLERANCE_SECONDS = 300;

// Why a delivery was refused, as facts safe to log: never the secret, the signatures or the
// body. "no-match" means the secret is not the one this endpoint signs with, or the body
// changed on the way; "stale-timestamp" means the signature matched but is older than 5 min.
export function describeSignatureFailure(
  rawBody: string,
  signature: string | null,
  secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): SignatureFailure {
  const bodyBytes = Buffer.byteLength(rawBody, "utf8");
  let bodyLivemode: boolean | null = null;
  try {
    const parsed = JSON.parse(rawBody) as { livemode?: unknown };
    if (typeof parsed.livemode === "boolean") bodyLivemode = parsed.livemode;
  } catch {
    // Not JSON: leave it unknown.
  }
  const base = { bodyBytes, bodyLivemode };
  if (!signature) return { reason: "no-header", ageSeconds: null, v1Count: 0, ...base };

  const parts = signature.split(",").map((part) => part.trim().split("="));
  const timestamp = Number(parts.find(([key]) => key === "t")?.[1]);
  const v1 = parts.flatMap(([key, value]) => (key === "v1" && value ? [value] : []));
  if (!Number.isFinite(timestamp) || v1.length === 0) {
    return {
      reason: "malformed-header",
      ageSeconds: null,
      v1Count: v1.length,
      ...base,
    };
  }
  const ageSeconds = nowSeconds - timestamp;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`, "utf8").digest();
  const matches = v1.some((hex) => {
    const given = Buffer.from(hex, "hex");
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
  if (!matches) return { reason: "no-match", ageSeconds, v1Count: v1.length, ...base };
  return {
    reason: Math.abs(ageSeconds) > TOLERANCE_SECONDS ? "stale-timestamp" : "sdk-refused",
    ageSeconds,
    v1Count: v1.length,
    ...base,
  };
}

import { describe, expect, it } from "vitest";
import { stripeEnv } from "./stripe-env";

const testKey = `sk_test_${"a".repeat(24)}`;
const liveKey = `sk_live_${"b".repeat(24)}`;
const hook = `whsec_${"c".repeat(24)}`;

describe("stripeEnv", () => {
  it("accepts a test key and says the payments are not live", () => {
    expect(stripeEnv({ STRIPE_SECRET_KEY: testKey, STRIPE_WEBHOOK_SECRET: hook })).toEqual({
      ok: true,
      secretKey: testKey,
      webhookSecret: hook,
      livemode: false,
    });
  });

  it("refuses a live key outside production or without the owner's switch", () => {
    for (const env of [
      { STRIPE_SECRET_KEY: liveKey, STRIPE_WEBHOOK_SECRET: hook },
      {
        STRIPE_SECRET_KEY: liveKey,
        STRIPE_WEBHOOK_SECRET: hook,
        VERCEL_ENV: "preview",
        STRIPE_LIVE: "on",
      },
      { STRIPE_SECRET_KEY: liveKey, STRIPE_WEBHOOK_SECRET: hook, VERCEL_ENV: "production" },
    ]) {
      const result = stripeEnv(env);
      expect(result.ok).toBe(false);
      expect(JSON.stringify(result)).not.toContain(liveKey);
    }
  });

  it("reads livemode from the key: a live key means real money", () => {
    const result = stripeEnv({
      STRIPE_SECRET_KEY: liveKey,
      STRIPE_WEBHOOK_SECRET: hook,
      VERCEL_ENV: "production",
      STRIPE_LIVE: "on",
    });
    expect(result.ok && result.livemode).toBe(true);
    const restricted = stripeEnv({
      STRIPE_SECRET_KEY: `rk_test_${"d".repeat(24)}`,
      STRIPE_WEBHOOK_SECRET: hook,
    });
    expect(restricted.ok && restricted.livemode).toBe(false);
  });

  it("names every missing or malformed variable", () => {
    expect(stripeEnv({})).toEqual({
      ok: false,
      invalid: ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"],
    });
    expect(
      stripeEnv({ STRIPE_SECRET_KEY: "pk_test_publishable", STRIPE_WEBHOOK_SECRET: hook }),
    ).toEqual({ ok: false, invalid: ["STRIPE_SECRET_KEY"] });
    expect(stripeEnv({ STRIPE_SECRET_KEY: testKey, STRIPE_WEBHOOK_SECRET: "secret" })).toEqual({
      ok: false,
      invalid: ["STRIPE_WEBHOOK_SECRET"],
    });
  });

  it("never repeats a value it refused", () => {
    const leaked = "sk_wrong_super_secret_value";
    const result = stripeEnv({ STRIPE_SECRET_KEY: leaked, STRIPE_WEBHOOK_SECRET: leaked });
    expect(JSON.stringify(result)).not.toContain(leaked);
  });
});

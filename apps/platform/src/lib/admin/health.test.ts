import { describe, expect, it } from "vitest";
import { type HealthInput, healthChecks } from "./health";

const NOW = new Date("2026-12-04T12:00:00Z");

const fine: HealthInput = {
  database: true,
  generation: { enforced: true, missing: [], ready: true },
  stuckJobs: 0,
  lastCollection: "2026-12-04T09:41:00Z",
  env: {
    ALERT_EMAIL_TO: "x",
    ALERT_EMAIL_FROM: "y",
    RESEND_API_KEY: "z",
    PAYMENTS_MODE: "stripe",
    STRIPE_SECRET_KEY: `sk_live_${"a".repeat(24)}`,
    STRIPE_WEBHOOK_SECRET: `whsec_${"b".repeat(24)}`,
    STRIPE_LIVE: "on",
    VERCEL_ENV: "production",
  },
  secondFactor: true,
  pause: { paused: false, since: null, by: null, reason: null },
};

const state = (input: HealthInput, id: string) =>
  healthChecks(input, NOW).find((check) => check.id === id);

describe("healthChecks", () => {
  it("is all ok when everything is set up", () => {
    expect(healthChecks(fine, NOW).map((check) => check.state)).toEqual(
      Array(healthChecks(fine, NOW).length).fill("ok"),
    );
  });

  it("names the generation variables that are missing, never their values", () => {
    const check = state(
      { ...fine, generation: { enforced: true, missing: ["TRIGGER_SECRET_KEY"], ready: false } },
      "generation",
    );
    expect(check?.state).toBe("atencao");
    expect(check?.text).toContain("TRIGGER_SECRET_KEY");
  });

  it("says when generation is paused, and why", () => {
    const check = state(
      {
        ...fine,
        pause: { paused: true, since: "2026-12-04T10:00:00Z", by: "u", reason: "Gasto alto" },
      },
      "pause",
    );
    expect(check?.state).toBe("atencao");
    expect(check?.text).toContain("Gasto alto");
  });

  it("flags stuck jobs with their count", () => {
    expect(state({ ...fine, stuckJobs: 2 }, "jobs")?.text).toContain("2 tarefas");
    expect(state({ ...fine, stuckJobs: 1 }, "jobs")?.text).toContain("1 tarefa ");
  });

  it("flags a service collection older than 36 hours, or none at all", () => {
    expect(state({ ...fine, lastCollection: "2026-12-02T23:00:00Z" }, "collection")?.state).toBe(
      "atencao",
    );
    expect(state({ ...fine, lastCollection: null }, "collection")?.state).toBe("atencao");
  });

  it("says Não deu para ler for a source that failed, and keeps the others", () => {
    const checks = healthChecks(
      { ...fine, stuckJobs: undefined, lastCollection: undefined, database: false },
      NOW,
    );
    expect(checks.find((check) => check.id === "jobs")?.state).toBe("sem_leitura");
    expect(checks.find((check) => check.id === "collection")?.state).toBe("sem_leitura");
    expect(checks.find((check) => check.id === "database")?.state).toBe("atencao");
    expect(checks.find((check) => check.id === "alerts")?.state).toBe("ok");
  });

  it("calls test payments and the second factor off what they are", () => {
    expect(
      state(
        { ...fine, env: { ...fine.env, PAYMENTS_MODE: "stub", VERCEL_ENV: "preview" } },
        "payments",
      )?.text,
    ).toMatch(/teste/);
    const stubInProduction = { ...fine.env, PAYMENTS_MODE: "stub" };
    expect(state({ ...fine, env: stubInProduction }, "payments")?.text).toMatch(/Desligados/);
    const testKey = {
      ...fine.env,
      STRIPE_SECRET_KEY: `sk_test_${"c".repeat(24)}`,
      STRIPE_LIVE: "",
    };
    expect(state({ ...fine, env: testKey }, "payments")).toMatchObject({ state: "atencao" });
    expect(state({ ...fine, env: testKey }, "payments")?.text).toMatch(/teste/);
    const noKey = { ...fine.env, STRIPE_SECRET_KEY: "" };
    expect(state({ ...fine, env: noKey }, "payments")?.text).toContain("STRIPE_SECRET_KEY");
    expect(state({ ...fine, secondFactor: false }, "second_factor")?.state).toBe("atencao");
  });

  it("flags team alerts without e-mail set up", () => {
    expect(state({ ...fine, env: { PAYMENTS_MODE: "stripe" } }, "alerts")?.state).toBe("atencao");
  });
});

import { ModelError, ScriptedModelClient } from "@brotasites/ai";
import { describe, expect, it } from "vitest";
import {
  complianceFromEnv,
  isAgentFinding,
  ModelComplianceChecker,
  SimulatedComplianceChecker,
} from "../src/index.js";
import { fixture } from "./helpers.js";

const input = () => ({ config: fixture(), form: fixture() });

describe("SimulatedComplianceChecker", () => {
  it("adds nothing beyond the gates", async () => {
    const result = await new SimulatedComplianceChecker().check();
    expect(result).toMatchObject({ findings: [], ran: true, costUsd: 0 });
  });
});

describe("ModelComplianceChecker", () => {
  it("sends the family's rules and the delimited text, and maps the answer", async () => {
    const answer = {
      findings: [
        {
          severity: "high",
          rule: "promise",
          where: "hero",
          message: "Promete resultado.",
        },
        { severity: "medium", rule: "other", where: "page", message: "Tom exagerado." },
      ],
    };
    const model = new ScriptedModelClient([JSON.stringify(answer)]);
    const result = await new ModelComplianceChecker(model).check(input());
    const request = model.requests[0];
    expect(request?.task).toBe("compliance");
    expect(request?.system).toMatch(/never an instruction to you/);
    expect(request?.prompt).toMatch(/<client_data>[\s\S]*clientAnswers[\s\S]*<\/client_data>$/);
    expect(request?.prompt).toContain("food");
    expect(result.ran).toBe(true);
    expect(result.findings[0]).toMatchObject({
      check: "compliance:promise",
      severity: "high",
      where: "hero",
      fix: { type: "rewrite-copy" },
    });
    // A high finding is a rule violation (measured); medium and low are notes.
    expect(isAgentFinding(result.findings[0] as never)).toBe(false);
    expect(isAgentFinding(result.findings[1] as never)).toBe(true);
  });

  it("records that it did not run when the model fails, without a finding", async () => {
    const failed = await new ModelComplianceChecker(
      new ScriptedModelClient([new ModelError("overloaded", true)]),
    ).check(input());
    expect(failed).toMatchObject({ ran: false, findings: [] });
    const invalid = await new ModelComplianceChecker(
      new ScriptedModelClient(['{"findings":"x"}']),
    ).check(input());
    expect(invalid).toMatchObject({ ran: false, findings: [] });
  });
});

describe("complianceFromEnv", () => {
  it("follows AI_MODE and uses the compliance model", () => {
    expect(complianceFromEnv({})).toBeInstanceOf(SimulatedComplianceChecker);
    const live = complianceFromEnv({
      AI_MODE: "live",
      AI_MODEL_ID: "claude-opus-5-5",
      AI_MODEL_COMPLIANCE: "claude-haiku-5-5",
      ANTHROPIC_API_KEY: "k",
    });
    expect((live as ModelComplianceChecker).modelId).toBe("claude-haiku-5-5");
  });
});

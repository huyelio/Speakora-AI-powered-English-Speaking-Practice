import { describe, expect, it } from "vitest";
import { parseGeneralAssessmentOutput } from "../src/modules/assessment/general-schema";
import { defaultDemoEmail, demoAssessment, parseArgs, silentWebm } from "./seed-learning-path-demo";

describe("seed-learning-path-demo", () => {
  it("needs a password, defaults the email and reads the flags", () => {
    expect(parseArgs(["--password", "secret123"])).toEqual({ email: defaultDemoEmail, password: "secret123", reset: false, fresh: false });
    expect(parseArgs(["--email", " E2E@Example.com ", "--password", "secret123", "--reset", "--fresh"]))
      .toEqual({ email: "e2e@example.com", password: "secret123", reset: true, fresh: true });
  });

  it("refuses a missing or short password and a bad email", () => {
    expect(parseArgs([])).toBeNull();
    expect(parseArgs(["--password", "short"])).toBeNull();
    expect(parseArgs(["--password", "--reset"])).toBeNull();
    expect(parseArgs(["--email", "nope", "--password", "secret123"])).toBeNull();
  });

  it("writes an assessment the result page can parse, tagged for a grammar review", () => {
    const output = demoAssessment();
    expect(parseGeneralAssessmentOutput(output)).toEqual(output);
    expect(output.recommendation_tags).toContain("GRAMMAR");
  });

  it("produces a WebM file the audio bucket accepts", () => {
    const audio = silentWebm();
    expect(audio.subarray(0, 4).toString("hex")).toBe("1a45dfa3");
    expect(audio.length).toBeGreaterThan(100);
  });
});

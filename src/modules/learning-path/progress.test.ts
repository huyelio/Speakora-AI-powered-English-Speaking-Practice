import { describe, expect, it } from "vitest";
import { catalogUnits } from "./catalog";
import type { CatalogUnit } from "./catalog/types";
import { catalogVersionOf } from "./test-fixtures";
import { deriveReviewSuggestions, reviewLaunch } from "./review";
import {
  currentStepIndex, deriveActivityView, derivePageState, deriveStepStatus,
  type Completion, type LaunchState,
} from "./step-status";

const [greetings] = catalogUnits as CatalogUnit[];
const id = (unit: CatalogUnit, type: string) => unit.activities.find((activity) => activity.type === type)!.id;
const done = (activityId: string, at = "2026-11-04T03:00:00Z", activityVersion = catalogVersionOf(activityId)): Completion =>
  ({ activityId, activityVersion, completionSource: activityId.endsWith("SPEAKING") ? "SOURCE_SESSION" : "ACKNOWLEDGED", completedAt: at });
let launchSeq = 0;
const launch = (unit: CatalogUnit, patch: Partial<LaunchState> = {}): LaunchState => ({
  launchId: `launch-${++launchSeq}`, stepId: `step-${unit.id}`, activityId: id(unit, "SPEAKING"), activityVersion: 1,
  sessionId: `session-${launchSeq}`, sessionStatus: "IN_PROGRESS", hasAssessment: false, recommendationTags: [],
  createdAt: `2026-11-0${launchSeq % 9 + 1}T00:00:00Z`, ...patch,
});
const views = (unit: CatalogUnit, completions: Completion[] = [], launches: LaunchState[] = []) =>
  unit.activities.map((activity) => deriveActivityView(activity, completions, launches));

describe("activity and step status", () => {
  it("keeps the step open after VOCAB alone (TC-05)", () => {
    const result = views(greetings, [done(id(greetings, "VOCAB"))]);
    expect(result.find((view) => view.activity.type === "VOCAB")).toMatchObject({ status: "DONE", completionSource: "ACKNOWLEDGED" });
    expect(deriveStepStatus(result)).toBe("IN_PROGRESS");
  });

  it("shows a launched speaking session as in progress, then waiting, never done without a completion (TC-07, TC-09)", () => {
    const speaking = (launches: LaunchState[]) => views(greetings, [], launches).find((view) => view.activity.type === "SPEAKING")!;
    expect(speaking([launch(greetings)])).toMatchObject({ status: "IN_PROGRESS", assessmentStatus: null });
    expect(speaking([launch(greetings, { sessionStatus: "PROCESSING" })])).toMatchObject({ status: "IN_PROGRESS", assessmentStatus: "WAITING_ASSESSMENT" });
    expect(speaking([launch(greetings, { sessionStatus: "FAILED" })])).toMatchObject({ status: "IN_PROGRESS", assessmentStatus: "ASSESSMENT_FAILED" });
    expect(speaking([launch(greetings, { sessionStatus: "COMPLETED", hasAssessment: true })]))
      .toMatchObject({ status: "IN_PROGRESS", assessmentStatus: "ASSESSMENT_AVAILABLE" });
  });

  it("completes the step only when every required activity is done; optional ones never count (TC-08)", () => {
    const required = ["VOCAB", "GRAMMAR_TIP", "SPEAKING"].map((type) => done(id(greetings, type)));
    expect(deriveStepStatus(views(greetings, required.slice(0, 2)))).toBe("IN_PROGRESS");
    expect(deriveStepStatus(views(greetings, required))).toBe("COMPLETED");
    expect(views(greetings, [done(id(greetings, "PRONUNCIATION"))]).find((view) => view.activity.type === "PRONUNCIATION"))
      .toMatchObject({ tracked: false, status: "NOT_STARTED" });
  });

  it("does not carry a completion over to a new activity version (TC-23)", () => {
    expect(views(greetings, [done(id(greetings, "VOCAB"), undefined, 2)])[0].status).toBe("NOT_STARTED");
  });

  it("picks the current step and the page state (TC-17)", () => {
    // Work done ahead on a later step never skips an unfinished earlier step.
    expect(currentStepIndex(["COMPLETED", "NOT_STARTED", "IN_PROGRESS"])).toBe(1);
    expect(currentStepIndex(["COMPLETED", "COMPLETED", "NOT_STARTED", "NOT_STARTED", "IN_PROGRESS"])).toBe(2);
    expect(currentStepIndex(["COMPLETED", "IN_PROGRESS", "COMPLETED"])).toBe(1);
    expect(currentStepIndex(["COMPLETED", "NOT_STARTED"])).toBe(1);
    expect(currentStepIndex(["COMPLETED"])).toBeNull();
    expect(derivePageState(false, [])).toBe("EMPTY");
    expect(derivePageState(true, ["COMPLETED", "IN_PROGRESS"])).toBe("READY");
    expect(derivePageState(true, ["COMPLETED", "COMPLETED"])).toBe("ALL_STEPS_DONE");
  });
});

describe("deriveReviewSuggestions", () => {
  const steps = [{ stepId: "step-1", unit: greetings }];

  it("maps skill tags of the latest graded roadmap session to the unit's activities (TC-12)", () => {
    const graded = launch(greetings, { sessionStatus: "COMPLETED", hasAssessment: true, recommendationTags: ["GRAMMAR", "FLUENCY", "COHERENCE"] });
    expect(deriveReviewSuggestions(steps, [graded])).toEqual([
      { stepId: "step-1", targetActivityId: id(greetings, "GRAMMAR_TIP"), tag: "GRAMMAR", sourceSessionId: graded.sessionId },
      { stepId: "step-1", targetActivityId: id(greetings, "SPEAKING"), tag: "FLUENCY", sourceSessionId: graded.sessionId },
    ]);
  });

  it("ignores topic tags, ungraded sessions and missing feedback (TC-13, TC-28)", () => {
    expect(deriveReviewSuggestions(steps, [launch(greetings, { sessionStatus: "COMPLETED", hasAssessment: true, recommendationTags: ["TRAVEL", "WORK"] })])).toEqual([]);
    expect(deriveReviewSuggestions(steps, [launch(greetings, { sessionStatus: "PROCESSING", recommendationTags: ["GRAMMAR"] })])).toEqual([]);
    expect(deriveReviewSuggestions(steps, [])).toEqual([]);
  });

  it("is cleared only by a newer graded session without the tag (TC-33)", () => {
    const old = launch(greetings, { sessionStatus: "COMPLETED", hasAssessment: true, recommendationTags: ["GRAMMAR"], createdAt: "2026-11-01T00:00:00Z" });
    const newer = launch(greetings, { sessionStatus: "COMPLETED", hasAssessment: true, recommendationTags: [], createdAt: "2026-11-02T00:00:00Z" });
    const pending = launch(greetings, { sessionStatus: "PROCESSING", createdAt: "2026-11-03T00:00:00Z" });
    expect(deriveReviewSuggestions(steps, [old, pending])).toHaveLength(1);
    expect(deriveReviewSuggestions(steps, [old, newer])).toEqual([]);
  });

  it("is cleared by a review done for it, without touching other suggestions (report §3.6)", () => {
    const graded = launch(greetings, { sessionStatus: "COMPLETED", hasAssessment: true, recommendationTags: ["GRAMMAR", "FLUENCY"] });
    const done = [{ sourceSessionId: graded.sessionId, targetActivityId: id(greetings, "GRAMMAR_TIP") }];
    expect(deriveReviewSuggestions(steps, [graded], done).map((entry) => entry.tag)).toEqual(["FLUENCY"]);
    // A review of an older session does not clear the suggestion of a newer one.
    expect(deriveReviewSuggestions(steps, [graded], [{ sourceSessionId: "older", targetActivityId: id(greetings, "GRAMMAR_TIP") }])).toHaveLength(2);
  });

  it("finds the review session of a suggestion, and never counts it as the activity's own session", () => {
    const graded = launch(greetings, { sessionStatus: "COMPLETED", hasAssessment: true, recommendationTags: ["FLUENCY"], createdAt: "2026-11-01T00:00:00Z" });
    const review = launch(greetings, { purpose: "REVIEW", reviewSourceSessionId: graded.sessionId, createdAt: "2026-11-02T00:00:00Z" });
    const [suggestion] = deriveReviewSuggestions(steps, [graded, review]);
    expect(suggestion.sourceSessionId).toBe(graded.sessionId);
    expect(reviewLaunch([graded, review], suggestion, 1)?.sessionId).toBe(review.sessionId);
    const speaking = views(greetings, [], [graded, review]).find((view) => view.activity.type === "SPEAKING")!;
    expect(speaking.latestSessionId).toBe(graded.sessionId);
  });
});

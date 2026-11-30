import { describe, expect, it } from "vitest";
import { catalogUnits } from "./catalog";
import type { CatalogUnit } from "./catalog/types";
import { catalogVersionOf, reviewWeakness } from "./test-fixtures";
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
  sessionId: `session-${launchSeq}`, sessionStatus: "IN_PROGRESS", hasAssessment: false,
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
  const graded = (patch: Partial<LaunchState> = {}) => launch(greetings, { sessionStatus: "COMPLETED", hasAssessment: true, ...patch });

  it("maps weak skills of the latest graded roadmap session to the unit's activities (TC-12)", () => {
    const session = graded();
    expect(deriveReviewSuggestions(steps, [session], [], reviewWeakness({ [session.sessionId]: ["GRAMMAR", "FLUENCY", "COHERENCE"] }))).toEqual([
      { stepId: "step-1", targetActivityId: id(greetings, "GRAMMAR_TIP"), tag: "GRAMMAR", sourceSessionId: session.sessionId },
      { stepId: "step-1", targetActivityId: id(greetings, "SPEAKING"), tag: "FLUENCY", sourceSessionId: session.sessionId },
    ]);
  });

  it("needs the weakness to recur in the profile and to show in the step's session", () => {
    const session = graded();
    // The session shows it, but the profile has not seen it twice yet.
    expect(deriveReviewSuggestions(steps, [session], [], reviewWeakness({ [session.sessionId]: ["GRAMMAR"] }, []))).toEqual([]);
    // The profile has it from other sessions, but this step's session does not show it.
    expect(deriveReviewSuggestions(steps, [session], [], reviewWeakness({ other: ["GRAMMAR"] }))).toEqual([]);
    expect(deriveReviewSuggestions(steps, [session])).toEqual([]);
  });

  it("ignores ungraded sessions and missing feedback (TC-13, TC-28)", () => {
    const pending = launch(greetings, { sessionStatus: "PROCESSING" });
    expect(deriveReviewSuggestions(steps, [pending], [], reviewWeakness({ [pending.sessionId]: ["GRAMMAR"] }))).toEqual([]);
    expect(deriveReviewSuggestions(steps, [], [], reviewWeakness({}))).toEqual([]);
  });

  it("is cleared only by a newer graded session without the weakness (TC-33)", () => {
    const old = graded({ createdAt: "2026-11-01T00:00:00Z" });
    const newer = graded({ createdAt: "2026-11-02T00:00:00Z" });
    const pending = launch(greetings, { sessionStatus: "PROCESSING", createdAt: "2026-11-03T00:00:00Z" });
    const weakness = reviewWeakness({ [old.sessionId]: ["GRAMMAR"] });
    expect(deriveReviewSuggestions(steps, [old, pending], [], weakness)).toHaveLength(1);
    expect(deriveReviewSuggestions(steps, [old, newer], [], weakness)).toEqual([]);
  });

  it("is cleared by a review done for it, without touching other suggestions (report §3.6)", () => {
    const session = graded();
    const weakness = reviewWeakness({ [session.sessionId]: ["GRAMMAR", "FLUENCY"] });
    const done = [{ sourceSessionId: session.sessionId, targetActivityId: id(greetings, "GRAMMAR_TIP") }];
    expect(deriveReviewSuggestions(steps, [session], done, weakness).map((entry) => entry.tag)).toEqual(["FLUENCY"]);
    // A review of an older session does not clear the suggestion of a newer one.
    expect(deriveReviewSuggestions(steps, [session], [{ sourceSessionId: "older", targetActivityId: id(greetings, "GRAMMAR_TIP") }], weakness)).toHaveLength(2);
  });

  it("finds the review session of a suggestion, and never counts it as the activity's own session", () => {
    const session = graded({ createdAt: "2026-11-01T00:00:00Z" });
    const review = launch(greetings, { purpose: "REVIEW", reviewSourceSessionId: session.sessionId, createdAt: "2026-11-02T00:00:00Z" });
    const [suggestion] = deriveReviewSuggestions(steps, [session, review], [], reviewWeakness({ [session.sessionId]: ["FLUENCY"] }));
    expect(suggestion.sourceSessionId).toBe(session.sessionId);
    expect(reviewLaunch([session, review], suggestion, 1)?.sessionId).toBe(review.sessionId);
    const speaking = views(greetings, [], [session, review]).find((view) => view.activity.type === "SPEAKING")!;
    expect(speaking.latestSessionId).toBe(session.sessionId);
  });

  it("points a pronunciation weakness at the unit's PRONUNCIATION activity with its weak words", () => {
    const session = graded();
    const weakness = reviewWeakness({
      [session.sessionId]: [{ skill: "PRONUNCIATION", words: ["think", "three", "bread", "weather", "thirty", "world"] }],
      other: [{ skill: "PRONUNCIATION", words: ["three"] }],
    });
    const [suggestion] = deriveReviewSuggestions(steps, [session], [], weakness);
    expect(suggestion).toMatchObject({ targetActivityId: id(greetings, "PRONUNCIATION"), tag: "PRONUNCIATION", sourceSessionId: session.sessionId });
    // At most five words: the one seen in two sources first, then the rest alphabetically.
    expect(suggestion.words!.map((entry) => entry.word)).toEqual(["three", "bread", "think", "thirty", "weather"]);
  });

  it("gives no pronunciation review for a unit without a PRONUNCIATION activity", () => {
    const withoutPronunciation = { ...greetings, activities: greetings.activities.filter((activity) => activity.type !== "PRONUNCIATION") };
    const session = launch(withoutPronunciation, { sessionStatus: "COMPLETED", hasAssessment: true });
    const weakness = reviewWeakness({ [session.sessionId]: [{ skill: "PRONUNCIATION", words: ["three", "think"] }] });
    expect(deriveReviewSuggestions([{ stepId: "step-1", unit: withoutPronunciation }], [session], [], weakness)).toEqual([]);
  });
});

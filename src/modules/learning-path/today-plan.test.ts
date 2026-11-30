import { describe, expect, it } from "vitest";
import { catalogUnits } from "./catalog";
import { mapSteps } from "./overview";
import type { Completion, LaunchState } from "./step-status";
import { reviewWeakness, snapshotUnits } from "./test-fixtures";
import { MAX_PLAN_ITEMS, planChanged, planToday, type PlanItem } from "./today-plan";
import type { StoredStep } from "./types";

const rows: StoredStep[] = snapshotUnits.slice(0, 3).map((snapshot, index) => ({
  id: `step-${index}`, roadmap_id: "roadmap-1", unit_id: catalogUnits[index].id, unit_version: 1, order_index: index + 1,
  selection_reason: "GOAL_MATCH", snapshot,
}));
const today = "2026-11-21";
const done = (activityId: string, at = "2026-11-10T03:00:00Z"): Completion => ({
  activityId, activityVersion: activityId.endsWith("GRAMMAR") ? 2 : 1, completionSource: activityId.endsWith("SPEAKING") ? "SOURCE_SESSION" : "ACKNOWLEDGED", completedAt: at,
});
const graded = (patch: Partial<LaunchState> = {}): LaunchState => ({
  launchId: "launch-1", stepId: "step-0", activityId: "A1_GREETINGS_SPEAKING", activityVersion: 1, sessionId: "session-1",
  sessionStatus: "COMPLETED", hasAssessment: true, createdAt: "2026-11-10T00:00:00Z", purpose: "INITIAL", ...patch,
});

function plan(input: {
  minutes: number; completions?: Completion[]; launches?: LaunchState[]; previous?: PlanItem[];
  reviewsDone?: { sourceSessionId: string; targetActivityId: string }[]; weak?: Parameters<typeof reviewWeakness>[0];
}) {
  const steps = mapSteps(rows, true, input.completions ?? [], input.launches ?? [], input.reviewsDone ?? [], reviewWeakness(input.weak ?? {}));
  const current = steps.find((step) => step.status !== "COMPLETED") ?? null;
  return planToday({
    steps, currentStepId: current?.id ?? null, minutesPerDay: input.minutes, previous: input.previous ?? [],
    reviewsDone: input.reviewsDone ?? [], today, localDate: (iso) => iso.slice(0, 10),
  });
}
const summary = (items: PlanItem[]) => items.map((item) => `${item.activityId}:${item.state}`);

describe("planToday", () => {
  it("fills the budget with the current step's work in order, and adds nothing that does not fit", () => {
    const result = plan({ minutes: 15 });
    expect(summary(result.items)).toEqual(["A1_GREETINGS_VOCAB:PLANNED", "A1_GREETINGS_GRAMMAR:PLANNED", "A1_GREETINGS_SPEAKING:PLANNED"]);
    expect(result).toMatchObject({ minutesPerDay: 15, usedMinutes: 0, remainingMinutes: 15, extra: null });
    // 5 minutes: the vocabulary fits; grammar and speaking do not, and speaking is never split.
    expect(summary(plan({ minutes: 5 }).items)).toEqual(["A1_GREETINGS_VOCAB:PLANNED"]);
  });

  it("takes the next step only once the current step's work is all planned, knowledge first, at most four items", () => {
    const result = plan({ minutes: 30 });
    expect(result.items).toHaveLength(MAX_PLAN_ITEMS);
    expect(result.items.map((item) => [item.activityId, item.reason])).toEqual([
      ["A1_GREETINGS_VOCAB", "CONTINUE"], ["A1_GREETINGS_GRAMMAR", "CONTINUE"], ["A1_GREETINGS_SPEAKING", "CONTINUE"], ["A1_INTRO_VOCAB", "NEW"],
    ]);
  });

  it("offers the shortest task to go over the estimate when nothing fits, and the next one when today's plan is done", () => {
    const onlySpeaking = plan({ minutes: 5, completions: [done("A1_GREETINGS_VOCAB"), done("A1_GREETINGS_GRAMMAR")] });
    expect(onlySpeaking.items).toEqual([]);
    expect(onlySpeaking.extra).toMatchObject({ activityId: "A1_GREETINGS_SPEAKING", estimatedMinutes: 7 });

    const first = plan({ minutes: 5 });
    const finished = plan({ minutes: 5, completions: [done("A1_GREETINGS_VOCAB", `${today}T02:00:00Z`)], previous: first.items });
    expect(summary(finished.items)).toEqual(["A1_GREETINGS_VOCAB:DONE"]);
    expect(finished).toMatchObject({ usedMinutes: 3, remainingMinutes: 2 });
    expect(finished.extra?.activityId).toBe("A1_GREETINGS_GRAMMAR");
  });

  it("keeps done items and their minutes, and cancels, never deletes, items a smaller budget drops (UC-13 5a)", () => {
    const morning = plan({ minutes: 15 });
    const afterVocab = plan({ minutes: 15, completions: [done("A1_GREETINGS_VOCAB", `${today}T02:00:00Z`)], previous: morning.items });
    expect(summary(afterVocab.items)).toEqual(["A1_GREETINGS_VOCAB:DONE", "A1_GREETINGS_GRAMMAR:PLANNED", "A1_GREETINGS_SPEAKING:PLANNED"]);
    expect(afterVocab.usedMinutes).toBe(3);

    const smaller = plan({ minutes: 10, completions: [done("A1_GREETINGS_VOCAB", `${today}T02:00:00Z`)], previous: afterVocab.items });
    expect(summary(smaller.items)).toEqual(["A1_GREETINGS_VOCAB:DONE", "A1_GREETINGS_GRAMMAR:PLANNED", "A1_GREETINGS_SPEAKING:CANCELLED"]);
    // A cancelled item does not count towards the four.
    expect(smaller.items.filter((item) => item.state !== "CANCELLED").length).toBeLessThanOrEqual(MAX_PLAN_ITEMS);
  });

  it("counts work finished today outside the plan against today's minutes", () => {
    const result = plan({ minutes: 10, completions: [done("A1_GREETINGS_VOCAB", `${today}T01:00:00Z`)] });
    expect(summary(result.items)).toEqual(["A1_GREETINGS_VOCAB:DONE", "A1_GREETINGS_GRAMMAR:PLANNED"]);
    expect(result.remainingMinutes).toBe(7);
  });

  it("puts one review first, and marks it done once the review is recorded (report §3.6)", () => {
    const completions = [done("A1_GREETINGS_VOCAB"), done("A1_GREETINGS_GRAMMAR"), done("A1_GREETINGS_SPEAKING")];
    const launches = [graded()];
    const weak = { "session-1": ["GRAMMAR", "FLUENCY"] as const };
    const result = plan({ minutes: 15, completions, launches, weak });
    expect(result.items[0]).toMatchObject({ kind: "REVIEW", activityId: "A1_GREETINGS_GRAMMAR", reason: "REVIEW", reviewTag: "GRAMMAR", sourceSessionId: "session-1" });
    expect(result.items.filter((item) => item.kind === "REVIEW")).toHaveLength(1);
    expect(result.items.slice(1).map((item) => item.stepId)).toEqual(["step-1", "step-1"]);

    const reviewsDone = [{ sourceSessionId: "session-1", targetActivityId: "A1_GREETINGS_GRAMMAR" }];
    const later = plan({ minutes: 15, completions, launches, reviewsDone, previous: result.items, weak });
    expect(later.items[0]).toMatchObject({ kind: "REVIEW", state: "DONE" });
    // One review a day: the next suggestion waits for tomorrow.
    expect(later.items.filter((item) => item.kind === "REVIEW")).toHaveLength(1);
  });

  it("keeps a planned review on the next reconcile, and brings back a cancelled item without a duplicate", () => {
    const completions = [done("A1_GREETINGS_VOCAB"), done("A1_GREETINGS_GRAMMAR"), done("A1_GREETINGS_SPEAKING")];
    const launches = [graded()];
    const weak = { "session-1": ["GRAMMAR"] as const };
    const first = plan({ minutes: 15, completions, launches, weak });
    const again = plan({ minutes: 15, completions, launches, previous: first.items, weak });
    expect(again.items).toEqual(first.items);
    expect(again.items[0]).toMatchObject({ kind: "REVIEW", state: "PLANNED" });

    const smaller = plan({ minutes: 5, previous: plan({ minutes: 15 }).items });
    expect(summary(smaller.items)).toContain("A1_GREETINGS_GRAMMAR:CANCELLED");
    const bigger = plan({ minutes: 15, previous: smaller.items });
    expect(summary(bigger.items)).toEqual(["A1_GREETINGS_VOCAB:PLANNED", "A1_GREETINGS_GRAMMAR:PLANNED", "A1_GREETINGS_SPEAKING:PLANNED"]);
    expect(new Set(bigger.items.map((item) => item.key)).size).toBe(bigger.items.length);
  });

  it("plans a pronunciation review although its activity is never tracked as done", () => {
    const completions = [done("A1_GREETINGS_VOCAB"), done("A1_GREETINGS_GRAMMAR"), done("A1_GREETINGS_SPEAKING")];
    const result = plan({ minutes: 15, completions, launches: [graded()], weak: { "session-1": [{ skill: "PRONUNCIATION", words: ["three", "think"] }] } });
    expect(result.items[0]).toMatchObject({
      kind: "REVIEW", activityType: "PRONUNCIATION", reviewTag: "PRONUNCIATION", sourceSessionId: "session-1", estimatedMinutes: 3,
    });
    expect(result.items.filter((item) => item.kind === "REVIEW")).toHaveLength(1);
  });

  it("skips speaking that is being assessed, so the next step may start, and gives the same plan for the same input", () => {
    const waiting = graded({ sessionStatus: "PROCESSING", hasAssessment: false });
    expect(summary(plan({ minutes: 15, launches: [waiting] }).items)).toEqual([
      "A1_GREETINGS_VOCAB:PLANNED", "A1_GREETINGS_GRAMMAR:PLANNED", "A1_INTRO_VOCAB:PLANNED", "A1_INTRO_GRAMMAR:PLANNED",
    ]);
    const result = plan({ minutes: 20 });
    expect(plan({ minutes: 20 })).toEqual(result);
    expect(planChanged(result.items, plan({ minutes: 20, previous: result.items }))).toBe(false);
    expect(planChanged(null, result)).toBe(true);
  });
});

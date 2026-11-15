import { beforeEach, describe, expect, it, vi } from "vitest";
import { catalogUnits } from "./catalog";
import { fixtureLessonRows, fixtureLessons, snapshotUnits } from "./test-fixtures";

const { getSupabaseAdminClient } = vi.hoisted(() => ({ getSupabaseAdminClient: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("../../lib/supabase/server", () => ({ getSupabaseAdminClient }));

import { RoadmapError } from "./errors";
import { acknowledgeActivity, confirmRoadmap, getLearningPathOverview, launchSpeaking, previewRoadmap } from "./repository";

type Result = { data: unknown; error: unknown };
type Call = { table: string; method: string; args: unknown[] };

/** Chainable fake: every call is recorded; awaiting the chain or `maybeSingle()` yields the table's next queued result. */
function fakeDb(results: Record<string, Result[]>, rpcResults: Record<string, Result> = {}) {
  const calls: Call[] = [];
  const next = (table: string) => results[table]?.shift() ?? { data: null, error: null };
  const from = (table: string) => {
    let pending: Result | null = null;
    const resolve = () => (pending ??= next(table));
    const query: Record<string, unknown> = {};
    for (const method of ["select", "eq", "in", "order", "upsert", "insert", "update", "delete"]) {
      query[method] = (...args: unknown[]) => { calls.push({ table, method, args }); return query; };
    }
    query.maybeSingle = () => { calls.push({ table, method: "maybeSingle", args: [] }); return Promise.resolve(resolve()); };
    query.then = (onFulfilled: (value: Result) => unknown, onRejected?: (reason: unknown) => unknown) => Promise.resolve(resolve()).then(onFulfilled, onRejected);
    return query;
  };
  const rpc = vi.fn((name: string, _args?: unknown) => Promise.resolve(rpcResults[name] ?? { data: null, error: null }));
  getSupabaseAdminClient.mockReturnValue({ from, rpc });
  return { calls, rpc };
}

const user = "10000000-0000-4000-8000-000000000001";
const allQuestions = { data: catalogUnits.flatMap((unit) => unit.activities.flatMap((activity) => activity.type === "SPEAKING"
  ? activity.source.questionCodes.map((code) => ({ code, topics: { slug: activity.source.topicSlug } })) : [])), error: null };
const stepRow = (unitIndex: number, status = "ACTIVE") => ({
  id: `step-${unitIndex}`, roadmap_id: "roadmap-1", unit_id: catalogUnits[unitIndex].id, unit_version: 1, order_index: unitIndex + 1,
  selection_reason: "GOAL_MATCH", snapshot: snapshotUnits[unitIndex], learner_roadmaps: { user_id: user, status },
});
const allLessons = { data: fixtureLessonRows, error: null };

describe("learning path repository", () => {
  beforeEach(() => vi.clearAllMocks());

  it("previews without writing and reports NO_CONTENT with real alternatives", async () => {
    const { calls, rpc } = fakeDb({ questions: [allQuestions, allQuestions], grammar_items: [allLessons, allLessons] });
    expect((await previewRoadmap({ goalCode: "DAILY_COMMUNICATION", contentLevel: "A1", minutesPerDay: 15 })).steps).toHaveLength(6);
    const none = await previewRoadmap({ goalCode: "DAILY_COMMUNICATION", contentLevel: "B1", minutesPerDay: 15 });
    expect(none).toMatchObject({ pageState: "NO_CONTENT", steps: [], availableChoices: [{ goalCode: "DAILY_COMMUNICATION", contentLevel: "A1" }] });
    expect(calls.some((call) => ["insert", "upsert", "update", "delete"].includes(call.method))).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("drops a unit whose speaking question is missing from the bank (TC-18)", async () => {
    const withoutOne = { data: (allQuestions.data as { code: string }[]).filter((row) => row.code !== "GENERAL_HOBBIES_B_005"), error: null };
    fakeDb({ questions: [withoutOne], grammar_items: [allLessons] });
    const preview = await previewRoadmap({ goalCode: "DAILY_COMMUNICATION", contentLevel: "A1", minutesPerDay: 15 });
    expect(preview.steps.map((step) => step.unitId)).not.toContain("UNIT_A1_FREE_TIME");
    expect(preview.gaps).toContainEqual({ unitId: "UNIT_A1_FREE_TIME", problem: "speaking source unavailable" });
  });

  it("drops a unit whose grammar lesson is not PUBLISHED", async () => {
    const withoutOne = { data: fixtureLessonRows.filter((row) => row.slug !== "a1-food-drink"), error: null };
    const { calls } = fakeDb({ questions: [allQuestions], grammar_items: [withoutOne] });
    const preview = await previewRoadmap({ goalCode: "DAILY_COMMUNICATION", contentLevel: "A1", minutesPerDay: 15 });
    expect(preview.steps.map((step) => step.unitId)).not.toContain("UNIT_A1_FOOD");
    expect(preview.gaps).toContainEqual({ unitId: "UNIT_A1_FOOD", problem: "grammar source unavailable" });
    expect(calls).toContainEqual({ table: "grammar_items", method: "eq", args: ["status", "PUBLISHED"] });
  });

  it("confirms the recomputed snapshots with a stable request hash and maps RPC conflicts", async () => {
    const { rpc } = fakeDb({ questions: [allQuestions, allQuestions], grammar_items: [allLessons, allLessons] },
      { confirm_learner_roadmap: { data: { roadmap_id: "r1", revision: 1, replayed: false }, error: null } });
    const input = { goalCode: "DAILY_COMMUNICATION", contentLevel: "A1", minutesPerDay: 15, requestId: "req-1", expectedRevision: null } as const;
    expect(await confirmRoadmap(user, input)).toEqual({ roadmapId: "r1", revision: 1, replayed: false });
    await confirmRoadmap(user, input);
    const [first, second] = rpc.mock.calls.map((call) => (call as unknown[])[1] as Record<string, unknown>);
    expect(first.p_request_hash).toBe(second.p_request_hash);
    expect((first.p_steps as { unit_id: string; snapshot: unknown }[]).map((step) => step.unit_id)).toHaveLength(6);
    expect(first).toMatchObject({ p_user_id: user, p_catalog_version: expect.any(String) });
    // Each step stores the published lesson it was confirmed with, version included.
    const greetings = (first.p_steps as { unit_id: string; snapshot: { activities: { type: string; preview?: { lesson?: unknown } }[] } }[])
      .find((step) => step.unit_id === "UNIT_A1_GREETINGS")!;
    expect(greetings.snapshot.activities.find((activity) => activity.type === "GRAMMAR_TIP")!.preview!.lesson)
      .toEqual(fixtureLessons.get("a1-greetings"));

    fakeDb({ questions: [allQuestions], grammar_items: [allLessons] }, { confirm_learner_roadmap: { data: null, error: { message: "CONFLICT_REVISION" } } });
    await expect(confirmRoadmap(user, input)).rejects.toMatchObject({ code: "CONFLICT_REVISION", status: 409 });
  });

  it("acknowledges only VOCAB and GRAMMAR_TIP of the learner's ACTIVE roadmap (TC-05, TC-35)", async () => {
    const passed = Object.fromEntries(catalogUnits[0].activities.find((activity) => activity.type === "VOCAB")!.preview.words.map((word) => [word.en, word.en]));
    let db = fakeDb({ learner_roadmap_steps: [{ data: stepRow(0), error: null }] });
    expect(await acknowledgeActivity(user, "step-0", "A1_GREETINGS_VOCAB", passed)).toEqual({ status: "DONE" });
    expect(db.calls).toContainEqual({ table: "learner_roadmap_steps", method: "eq", args: ["learner_roadmaps.user_id", user] });
    const upsert = db.calls.find((call) => call.method === "upsert")!;
    expect(upsert.args[0]).toMatchObject({ user_id: user, activity_id: "A1_GREETINGS_VOCAB", activity_version: 1, completion_source: "ACKNOWLEDGED" });
    expect(upsert.args[1]).toEqual({ onConflict: "user_id,activity_id,activity_version", ignoreDuplicates: true });

    for (const [row, activityId, code] of [
      [stepRow(0), "A1_GREETINGS_SPEAKING", "INVALID_ACTIVITY_TYPE"],
      [stepRow(0), "A1_INTRO_VOCAB", "NOT_FOUND"],
      [stepRow(0, "ARCHIVED"), "A1_GREETINGS_GRAMMAR", "ROADMAP_NOT_ACTIVE"],
      [null, "A1_GREETINGS_VOCAB", "NOT_FOUND"],
    ] as const) {
      db = fakeDb({ learner_roadmap_steps: [{ data: row, error: null }] });
      await expect(acknowledgeActivity(user, "step-0", activityId, passed)).rejects.toMatchObject({ code });
      expect(db.calls.some((call) => call.method === "upsert")).toBe(false);
    }
  });

  it("completes VOCAB only after a passed practice, and GRAMMAR_TIP with the button alone", async () => {
    const words = catalogUnits[0].activities.find((activity) => activity.type === "VOCAB")!.preview.words.map((word) => word.en);
    const sheet = (choose: (word: string) => string) => Object.fromEntries(words.map((word) => [word, choose(word)]));
    for (const answers of [undefined, sheet((word) => word === words[0] ? words[1] : word), Object.fromEntries(Object.entries(sheet((word) => word)).slice(1))]) {
      const db = fakeDb({ learner_roadmap_steps: [{ data: stepRow(0), error: null }] });
      await expect(acknowledgeActivity(user, "step-0", "A1_GREETINGS_VOCAB", answers)).rejects.toMatchObject({ code: "VOCAB_PRACTICE_REQUIRED", status: 400 });
      expect(db.calls.some((call) => call.method === "upsert")).toBe(false);
    }
    const db = fakeDb({
      learner_roadmap_steps: [{ data: stepRow(0), error: null }],
      grammar_progress: [{ data: null, error: null }, { data: { learned_at: "2026-11-15T00:00:00Z" }, error: null }],
    });
    expect(await acknowledgeActivity(user, "step-0", "A1_GREETINGS_GRAMMAR")).toEqual({ status: "DONE" });
    const upserts = db.calls.filter((call) => call.method === "upsert");
    expect(upserts).toHaveLength(2);
    expect(upserts[0]).toMatchObject({ table: "roadmap_activity_progress", args: [{ activity_id: "A1_GREETINGS_GRAMMAR", activity_version: 2, completion_source: "ACKNOWLEDGED" }, expect.anything()] });
    // The snapshot's lesson is marked learned in the library too, once.
    const lesson = fixtureLessons.get("a1-greetings")!;
    expect(upserts[1]).toMatchObject({ table: "grammar_progress", args: [{ user_id: user, grammar_item_id: lesson.itemId, item_version: lesson.version }, { ignoreDuplicates: true }] });
  });

  it("launches through the owner-checked step and returns the practice URL", async () => {
    const { rpc } = fakeDb({ learner_roadmap_steps: [{ data: stepRow(0), error: null }] },
      { create_roadmap_practice_session: { data: [{ launch_id: "l1", session_id: "s1", replayed: false, resumed: false }], error: null } });
    expect(await launchSpeaking(user, { stepId: "step-0", activityId: "A1_GREETINGS_SPEAKING", requestId: "req", repeat: false }))
      .toEqual({ launchId: "l1", sessionId: "s1", nextUrl: "/practice/s1", replayed: false, resumed: false });
    expect(rpc).toHaveBeenCalledWith("create_roadmap_practice_session", expect.objectContaining({
      p_user_id: user, p_roadmap_id: "roadmap-1", p_step_id: "step-0", p_activity_id: "A1_GREETINGS_SPEAKING", p_repeat: false,
    }));
    expect(Object.keys(rpc.mock.calls[0][1] ?? {})).not.toContain("p_question_ids");

    fakeDb({ learner_roadmap_steps: [{ data: null, error: null }] });
    await expect(launchSpeaking(user, { stepId: "x", activityId: "A1_GREETINGS_SPEAKING", requestId: "req", repeat: false })).rejects.toBeInstanceOf(RoadmapError);
  });

  it("reads the overview without any write (TC-34)", async () => {
    const roadmap = { id: "roadmap-1", goal_code: "DAILY_COMMUNICATION", content_level: "A1", minutes_per_day: 15, revision: 2, created_at: "2026-11-01T00:00:00Z" };
    const { calls, rpc } = fakeDb({
      learner_roadmaps: [{ data: roadmap, error: null }],
      learner_roadmap_steps: [{ data: [stepRow(0), stepRow(1)].map(({ learner_roadmaps: _, ...row }) => row), error: null }],
      roadmap_activity_progress: [{ data: [{ activity_id: "A1_GREETINGS_VOCAB", activity_version: 1, completion_source: "ACKNOWLEDGED", completed_at: "2026-11-05T01:00:00Z" }], error: null }],
    }, { list_roadmap_launch_states: { data: [], error: null } });
    const overview = await getLearningPathOverview(user);
    expect(overview).toMatchObject({ pageState: "READY", currentStepId: "step-0", progress: { completedSteps: 0, totalSteps: 2 } });
    expect(overview.steps[0].activities[0]).toMatchObject({ status: "DONE", completionSource: "ACKNOWLEDGED" });
    expect(calls.some((call) => ["insert", "upsert", "update", "delete"].includes(call.method))).toBe(false);
    expect(rpc.mock.calls.map((call) => call[0])).toEqual(["list_roadmap_launch_states"]);
    expect(calls).toContainEqual({ table: "learner_roadmaps", method: "eq", args: ["user_id", user] });
    expect(calls).toContainEqual({ table: "roadmap_activity_progress", method: "eq", args: ["user_id", user] });

    fakeDb({ learner_roadmaps: [{ data: null, error: null }] });
    expect(await getLearningPathOverview(user)).toMatchObject({ pageState: "EMPTY", roadmap: null, review: null });
  });
});

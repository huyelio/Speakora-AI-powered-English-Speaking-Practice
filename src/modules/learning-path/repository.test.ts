import { beforeEach, describe, expect, it, vi } from "vitest";
import { catalogUnits } from "./catalog";
import { fixtureLessonRows, fixtureLessons, snapshotUnits } from "./test-fixtures";

const { getSupabaseAdminClient } = vi.hoisted(() => ({ getSupabaseAdminClient: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("../../lib/supabase/server", () => ({ getSupabaseAdminClient }));

import { RoadmapError } from "./errors";
import { acknowledgeActivity, acknowledgeReview, confirmRoadmap, getLearningPathOverview, launchSpeaking, previewRoadmap, reconcileTodayPlan, startPronunciationReview, syncCompletions } from "./repository";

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
    for (const method of ["select", "eq", "in", "or", "not", "gt", "limit", "order", "range", "upsert", "insert", "update", "delete"]) {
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
/** A graded General session whose grammar example carries a real correction (an A1 grammar weakness). */
const correctedGrammar = (sessionId: string, createdAt: string) => ({
  session_id: sessionId, created_at: createdAt, raw_output: {
    overall_feedback: "Ổn.", strengths: [], improvements: [], next_steps: [], useful_phrase: "Well, ...", recommendation_tags: [],
    criteria: {
      fluency_coherence: { summary: "Ổn.", example: null, level: "A1" },
      lexical_resource: { summary: "Ổn.", example: null, level: "A1" },
      grammatical_range_accuracy: { summary: "Sai thì.", example: { original: "She go to work", corrected: "She goes to work" }, level: "A1" },
    },
  },
});
const allQuestions = { data: catalogUnits.flatMap((unit) => unit.activities.flatMap((activity) => activity.type === "SPEAKING"
  ? activity.source.questionCodes.map((code) => ({ code, topics: { slug: activity.source.topicSlug } })) : [])), error: null };
const stepRow = (unitIndex: number, status = "ACTIVE") => ({
  id: `step-${unitIndex}`, roadmap_id: "roadmap-1", unit_id: catalogUnits[unitIndex].id, unit_version: 1, order_index: unitIndex + 1,
  selection_reason: "GOAL_MATCH", snapshot: snapshotUnits[unitIndex], learner_roadmaps: { user_id: user, status },
});
const allLessons = { data: fixtureLessonRows, error: null };
/** What complete_roadmap_activity returns: +10 for the task by default, totals after the grant. */
const completed = (overrides: Record<string, unknown> = {}) => ({
  data: { activity_xp: 10, step_xp: 0, step_completed: false, total_xp: 260, level: 2, ...overrides }, error: null,
});

describe("learning path repository", () => {
  beforeEach(() => vi.clearAllMocks());

  // Each preview reads the banks for the generator, then checks availability; NO_CONTENT checks it once more for the choices.
  it("previews without writing and reports NO_CONTENT with real alternatives", async () => {
    const { calls, rpc } = fakeDb({ questions: Array(5).fill(allQuestions), grammar_items: Array(5).fill(allLessons) });
    expect((await previewRoadmap(user, { goalCode: "DAILY_COMMUNICATION", contentLevel: "A1", minutesPerDay: 15 })).steps).toHaveLength(6);
    const none = await previewRoadmap(user, { goalCode: "DAILY_COMMUNICATION", contentLevel: "B1", minutesPerDay: 15 });
    expect(none).toMatchObject({
      pageState: "NO_CONTENT", steps: [],
      availableChoices: [{ goalCode: "DAILY_COMMUNICATION", contentLevel: "A1" }, { goalCode: "SOCIAL", contentLevel: "A1" }],
    });
    expect(calls.some((call) => ["insert", "upsert", "update", "delete"].includes(call.method))).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("drops a unit whose speaking question is missing from the bank (TC-18)", async () => {
    const withoutOne = { data: (allQuestions.data as { code: string }[]).filter((row) => row.code !== "GENERAL_HOBBIES_B_005"), error: null };
    fakeDb({ questions: [allQuestions, withoutOne], grammar_items: [allLessons, allLessons] });
    const preview = await previewRoadmap(user, { goalCode: "DAILY_COMMUNICATION", contentLevel: "A1", minutesPerDay: 15 });
    expect(preview.steps.map((step) => step.unitId)).not.toContain("UNIT_A1_FREE_TIME");
    expect(preview.gaps).toContainEqual({ unitId: "UNIT_A1_FREE_TIME", problem: "speaking source unavailable" });
  });

  it("drops a unit whose grammar lesson is not PUBLISHED", async () => {
    const withoutOne = { data: fixtureLessonRows.filter((row) => row.slug !== "a1-food-drink"), error: null };
    const { calls } = fakeDb({ questions: [allQuestions, allQuestions], grammar_items: [allLessons, withoutOne] });
    const preview = await previewRoadmap(user, { goalCode: "DAILY_COMMUNICATION", contentLevel: "A1", minutesPerDay: 15 });
    expect(preview.steps.map((step) => step.unitId)).not.toContain("UNIT_A1_FOOD");
    expect(preview.gaps).toContainEqual({ unitId: "UNIT_A1_FOOD", problem: "grammar source unavailable" });
    expect(calls).toContainEqual({ table: "grammar_items", method: "eq", args: ["status", "PUBLISHED"] });
  });

  it("confirms the recomputed snapshots with a stable request hash and maps RPC conflicts", async () => {
    const { rpc } = fakeDb({ questions: Array(4).fill(allQuestions), grammar_items: Array(4).fill(allLessons) },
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
    let db = fakeDb({ learner_roadmap_steps: [{ data: stepRow(0), error: null }] }, { complete_roadmap_activity: completed() });
    expect(await acknowledgeActivity(user, "step-0", "A1_GREETINGS_VOCAB", passed)).toEqual({
      status: "DONE",
      reward: { stepId: "step-0", activityId: "A1_GREETINGS_VOCAB", activityXp: 10, stepXp: 0, stepCompleted: false, totalXp: 260, level: 2, previousLevel: 2 },
    });
    expect(db.calls).toContainEqual({ table: "learner_roadmap_steps", method: "eq", args: ["learner_roadmaps.user_id", user] });
    expect(db.rpc).toHaveBeenCalledWith("complete_roadmap_activity", { p_user_id: user, p_step_id: "step-0", p_activity_id: "A1_GREETINGS_VOCAB" });
    expect(db.calls.some((call) => call.method === "upsert")).toBe(false);

    for (const [row, activityId, code] of [
      [stepRow(0), "A1_GREETINGS_SPEAKING", "INVALID_ACTIVITY_TYPE"],
      [stepRow(0), "A1_INTRO_VOCAB", "NOT_FOUND"],
      [stepRow(0, "ARCHIVED"), "A1_GREETINGS_GRAMMAR", "ROADMAP_NOT_ACTIVE"],
      [null, "A1_GREETINGS_VOCAB", "NOT_FOUND"],
    ] as const) {
      db = fakeDb({ learner_roadmap_steps: [{ data: row, error: null }] });
      await expect(acknowledgeActivity(user, "step-0", activityId, passed)).rejects.toMatchObject({ code });
      expect(db.rpc).not.toHaveBeenCalled();
    }

    // The RPC re-checks ownership; its error code is mapped like the others.
    fakeDb({ learner_roadmap_steps: [{ data: stepRow(0), error: null }] }, { complete_roadmap_activity: { data: null, error: { message: "ROADMAP_NOT_ACTIVE" } } });
    await expect(acknowledgeActivity(user, "step-0", "A1_GREETINGS_VOCAB", passed)).rejects.toMatchObject({ code: "ROADMAP_NOT_ACTIVE", status: 409 });
  });

  it("reports the step bonus and a level-up, and no XP on a replay", async () => {
    const passed = Object.fromEntries(catalogUnits[0].activities.find((activity) => activity.type === "VOCAB")!.preview.words.map((word) => [word.en, word.en]));
    fakeDb({ learner_roadmap_steps: [{ data: stepRow(0), error: null }] },
      { complete_roadmap_activity: completed({ step_xp: 30, step_completed: true, total_xp: 270 }) });
    expect((await acknowledgeActivity(user, "step-0", "A1_GREETINGS_VOCAB", passed)).reward)
      .toMatchObject({ activityXp: 10, stepXp: 30, stepCompleted: true, level: 2, previousLevel: 1 });
    fakeDb({ learner_roadmap_steps: [{ data: stepRow(0), error: null }] },
      { complete_roadmap_activity: completed({ activity_xp: 0 }) });
    expect((await acknowledgeActivity(user, "step-0", "A1_GREETINGS_VOCAB", passed)).reward).toMatchObject({ activityXp: 0, stepXp: 0, level: 2, previousLevel: 2 });
  });

  it("completes VOCAB only after a passed practice, and GRAMMAR_TIP with the button alone", async () => {
    const words = catalogUnits[0].activities.find((activity) => activity.type === "VOCAB")!.preview.words.map((word) => word.en);
    const sheet = (choose: (word: string) => string) => Object.fromEntries(words.map((word) => [word, choose(word)]));
    for (const answers of [undefined, sheet((word) => word === words[0] ? words[1] : word), Object.fromEntries(Object.entries(sheet((word) => word)).slice(1))]) {
      const db = fakeDb({ learner_roadmap_steps: [{ data: stepRow(0), error: null }] });
      await expect(acknowledgeActivity(user, "step-0", "A1_GREETINGS_VOCAB", answers)).rejects.toMatchObject({ code: "VOCAB_PRACTICE_REQUIRED", status: 400 });
      expect(db.rpc).not.toHaveBeenCalled();
    }
    const db = fakeDb({
      learner_roadmap_steps: [{ data: stepRow(0), error: null }],
      grammar_progress: [{ data: null, error: null }, { data: { learned_at: "2026-11-15T00:00:00Z" }, error: null }],
    }, { complete_roadmap_activity: completed() });
    expect(await acknowledgeActivity(user, "step-0", "A1_GREETINGS_GRAMMAR")).toMatchObject({ status: "DONE" });
    expect(db.rpc).toHaveBeenCalledWith("complete_roadmap_activity", expect.objectContaining({ p_activity_id: "A1_GREETINGS_GRAMMAR" }));
    // The snapshot's lesson is marked learned in the library too, once.
    const lesson = fixtureLessons.get("a1-greetings")!;
    const upserts = db.calls.filter((call) => call.method === "upsert");
    expect(upserts).toHaveLength(1);
    expect(upserts[0]).toMatchObject({ table: "grammar_progress", args: [{ user_id: user, grammar_item_id: lesson.itemId, item_version: lesson.version }, { ignoreDuplicates: true }] });
  });

  it("returns the speaking rewards of a sync, with a level-up only on the last one", async () => {
    fakeDb({}, { sync_roadmap_completions: { data: {
      updated: 2, total_xp: 500, level: 3,
      rewards: [
        { step_id: "step-0", activity_id: "A1_GREETINGS_SPEAKING", activity_xp: 10, step_xp: 30, step_completed: true },
        { step_id: "step-1", activity_id: "A1_INTRO_SPEAKING", activity_xp: 10, step_xp: 0, step_completed: false },
      ],
    }, error: null } });
    const result = await syncCompletions(user);
    expect(result.updated).toBe(2);
    expect(result.rewards.map((reward) => [reward.stepId, reward.activityXp + reward.stepXp, reward.previousLevel, reward.level]))
      .toEqual([["step-0", 40, 2, 2], ["step-1", 10, 2, 3]]);
    fakeDb({}, { sync_roadmap_completions: { data: { updated: 0, total_xp: 0, level: 1, rewards: [] }, error: null } });
    expect(await syncCompletions(user)).toEqual({ updated: 0, rewards: [] });
  });

  it("records a knowledge review only for the suggestion shown now, and finishing the activity counts as its review (report §3.6)", async () => {
    const source = "20000000-0000-4000-8000-000000000001";
    // The model's tags are ignored: VOCABULARY below never raises a review.
    const graded = { data: [{ launch_id: "l1", step_id: "step-0", activity_id: "A1_GREETINGS_SPEAKING", activity_version: 1, session_id: source,
      session_status: "COMPLETED", has_assessment: true, recommendation_tags: ["GRAMMAR", "VOCABULARY"], created_at: "2026-11-05T00:00:00Z", purpose: "INITIAL" }], error: null };
    // Grammar corrections in the source session and in an earlier free-practice session: a recurring weakness.
    const grammarWeak = () => [
      { data: [correctedGrammar(source, "2026-11-05T01:00:00Z"), correctedGrammar("free-1", "2026-11-04T01:00:00Z")], error: null },
      { data: [correctedGrammar(source, "2026-11-05T01:00:00Z")], error: null },
    ];
    let db = fakeDb({ learner_roadmap_steps: [{ data: stepRow(0), error: null }], session_assessments: grammarWeak() },
      { list_roadmap_launch_states: graded, complete_roadmap_review: { data: { recorded: true }, error: null } });
    expect(await acknowledgeReview(user, { stepId: "step-0", activityId: "A1_GREETINGS_GRAMMAR", sourceSessionId: source })).toEqual({ recorded: true });
    expect(db.rpc).toHaveBeenCalledWith("complete_roadmap_review", {
      p_user_id: user, p_step_id: "step-0", p_target_activity_id: "A1_GREETINGS_GRAMMAR", p_tag: "GRAMMAR", p_source_session_id: source,
    });

    // No suggestion for that activity or session, or one already reviewed: refused before any write.
    for (const [activityId, sourceSessionId, reviews] of [
      ["A1_GREETINGS_VOCAB", source, []],
      ["A1_GREETINGS_GRAMMAR", "20000000-0000-4000-8000-000000000002", []],
      ["A1_GREETINGS_GRAMMAR", source, [{ source_session_id: source, target_activity_id: "A1_GREETINGS_GRAMMAR" }]],
    ] as const) {
      db = fakeDb({ learner_roadmap_steps: [{ data: stepRow(0), error: null }], roadmap_review_completions: [{ data: reviews, error: null }], session_assessments: grammarWeak() },
        { list_roadmap_launch_states: graded });
      await expect(acknowledgeReview(user, { stepId: "step-0", activityId, sourceSessionId })).rejects.toMatchObject({ code: "NOT_FOUND" });
      expect(db.rpc).not.toHaveBeenCalledWith("complete_roadmap_review", expect.anything());
    }

    // Learning the lesson for the first time while the suggestion is open records the review as well.
    db = fakeDb({ learner_roadmap_steps: [{ data: stepRow(0), error: null }], grammar_progress: [{ data: null, error: null }, { data: { learned_at: "2026-11-06T00:00:00Z" }, error: null }], session_assessments: grammarWeak() },
      { complete_roadmap_activity: completed(), list_roadmap_launch_states: graded, complete_roadmap_review: { data: { recorded: true }, error: null } });
    await acknowledgeActivity(user, "step-0", "A1_GREETINGS_GRAMMAR");
    expect(db.rpc).toHaveBeenCalledWith("complete_roadmap_review", expect.objectContaining({ p_target_activity_id: "A1_GREETINGS_GRAMMAR", p_source_session_id: source }));

    // A single session with the weakness is not enough: nothing to review yet.
    db = fakeDb({ learner_roadmap_steps: [{ data: stepRow(0), error: null }], session_assessments: [
      { data: [correctedGrammar(source, "2026-11-05T01:00:00Z")], error: null }, { data: [correctedGrammar(source, "2026-11-05T01:00:00Z")], error: null },
    ] }, { list_roadmap_launch_states: graded });
    await expect(acknowledgeReview(user, { stepId: "step-0", activityId: "A1_GREETINGS_GRAMMAR", sourceSessionId: source })).rejects.toMatchObject({ code: "NOT_FOUND" });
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

  it("saves today's plan only when it changed, and retries once on a concurrent save (UC-13 step 5)", async () => {
    const roadmap = { id: "roadmap-1", goal_code: "DAILY_COMMUNICATION", content_level: "A1", minutes_per_day: 15, revision: 2, created_at: "2026-11-01T00:00:00Z" };
    const steps = [stepRow(0), stepRow(1)].map(({ learner_roadmaps: _, ...row }) => row);
    const tables = (plan: unknown) => ({
      learner_roadmaps: [{ data: roadmap, error: null }, { data: roadmap, error: null }],
      learner_roadmap_steps: [{ data: steps, error: null }, { data: steps, error: null }],
      profiles: [{ data: { timezone: "Asia/Ho_Chi_Minh" }, error: null }, { data: { timezone: "Asia/Ho_Chi_Minh" }, error: null }],
      roadmap_daily_plans: [{ data: plan, error: null }, { data: plan, error: null }],
    });
    let db = fakeDb(tables(null), { list_roadmap_launch_states: { data: [], error: null }, save_roadmap_daily_plan: { data: { revision: 1 }, error: null } });
    expect(await reconcileTodayPlan(user)).toBe(true);
    const saved = (db.rpc.mock.calls.find((call) => call[0] === "save_roadmap_daily_plan")![1]) as Record<string, unknown>;
    expect(saved).toMatchObject({ p_user_id: user, p_roadmap_id: "roadmap-1", p_roadmap_revision: 2, p_minutes: 15, p_expected_revision: null, p_timezone: "Asia/Ho_Chi_Minh" });
    expect((saved.p_items as { activityId: string; state: string }[]).map((item) => `${item.activityId}:${item.state}`))
      .toEqual(["A1_GREETINGS_VOCAB:PLANNED", "A1_GREETINGS_GRAMMAR:PLANNED", "A1_GREETINGS_SPEAKING:PLANNED"]);
    expect(saved.p_local_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    // The same plan stored already: nothing is written, and the read-only overview shows it.
    db = fakeDb(tables({ roadmap_id: "roadmap-1", revision: 1, items: saved.p_items }), { list_roadmap_launch_states: { data: [], error: null } });
    expect(await reconcileTodayPlan(user)).toBe(false);
    expect(db.rpc).not.toHaveBeenCalledWith("save_roadmap_daily_plan", expect.anything());
    db = fakeDb(tables({ roadmap_id: "roadmap-1", revision: 1, items: saved.p_items }), { list_roadmap_launch_states: { data: [], error: null } });
    expect((await getLearningPathOverview(user)).today).toMatchObject({ minutesPerDay: 15, usedMinutes: 0, items: saved.p_items });

    // A concurrent save: read again and save once more, then give up with the error.
    db = fakeDb(tables(null), { list_roadmap_launch_states: { data: [], error: null }, save_roadmap_daily_plan: { data: null, error: { message: "CONFLICT_REVISION" } } });
    await expect(reconcileTodayPlan(user)).rejects.toMatchObject({ code: "CONFLICT_REVISION" });
    expect(db.rpc.mock.calls.filter((call) => call[0] === "save_roadmap_daily_plan")).toHaveLength(2);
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

describe("pronunciation reviews", () => {
  beforeEach(() => vi.clearAllMocks());

  const source = "20000000-0000-4000-8000-000000000001";
  const graded = { data: [{ launch_id: "l1", step_id: "step-0", activity_id: "A1_GREETINGS_SPEAKING", activity_version: 1, session_id: source,
    session_status: "COMPLETED", has_assessment: true, recommendation_tags: [], created_at: "2026-11-05T00:00:00Z", purpose: "INITIAL" }], error: null };
  const fine = (sessionId: string, createdAt: string) => ({ ...correctedGrammar(sessionId, createdAt), raw_output: {
    ...correctedGrammar(sessionId, createdAt).raw_output,
    criteria: { ...correctedGrammar(sessionId, createdAt).raw_output.criteria, grammatical_range_accuracy: { summary: "Ổn.", example: null, level: "A1" } },
  } });
  const spoken = (text: string, accuracy: number) => ({ text, accuracy, syllables: [{ accuracy: 90, isMissing: false, isExtra: false }] });
  const answer = (...words: ReturnType<typeof spoken>[]) => [{ transcripts: [{ pronunciation: {
    provider: "azure", result: { schemaVersion: 2, languageCode: "en", overall: { accuracy: 75 }, words },
  } }] }];
  /** The source session and an earlier free-practice session both have two weak spoken words: a recurring weakness. */
  const evidence = (pronunciationSessions: Result[]) => ({
    learner_roadmap_steps: [{ data: stepRow(0), error: null }],
    session_assessments: [
      { data: [fine(source, "2026-11-05T01:00:00Z"), fine("free-1", "2026-11-04T01:00:00Z")], error: null },
      { data: [fine(source, "2026-11-05T01:00:00Z")], error: null },
    ],
    session_questions: [{ data: [
      { session_id: source, user_answers: answer(spoken("three", 50), spoken("think", 60), spoken("fine", 95)) },
      { session_id: "free-1", user_answers: answer(spoken("three", 40), spoken("weather", 55)) },
    ], error: null }],
    // The loader's word pronunciation sessions first, then the sessions made for the review.
    pronunciation_sessions: [{ data: [], error: null }, ...pronunciationSessions],
    vocabulary_items: [{ data: [{ id: "v-three", word: "three", topic_id: "topic-1" }], error: null }],
    practice_sessions: [{ data: { completed_at: "2026-11-05T00:30:00Z" }, error: null }],
  });

  it("starts a word pronunciation session of the practisable weak words, at the step's topic and band", async () => {
    const { calls, rpc } = fakeDb(evidence([{ data: [], error: null }]),
      { list_roadmap_launch_states: graded, create_pronunciation_session: { data: [{ session_id: "p-new" }], error: null } });
    expect(await startPronunciationReview(user, "step-0")).toEqual({ pronunciationSessionId: "p-new", nextUrl: "/pronunciation/p-new", resumed: false });
    expect(rpc).toHaveBeenCalledWith("create_pronunciation_session", {
      p_user_id: user, p_topic_id: "topic-1", p_level: "BEGINNER", p_item_ids: ["v-three"], p_source_session_id: null,
    });
    // Only the step's topic, at its band, ready for pronunciation practice.
    const vocabulary = calls.filter((call) => call.table === "vocabulary_items");
    expect(vocabulary).toContainEqual({ table: "vocabulary_items", method: "eq", args: ["topics.slug", "social-situations"] });
    expect(vocabulary).toContainEqual({ table: "vocabulary_items", method: "eq", args: ["level", "BEGINNER"] });
    expect(vocabulary).toContainEqual({ table: "vocabulary_items", method: "not", args: ["pronunciation_ipa", "is", null] });
    // The review session must come after the graded source session.
    expect(calls).toContainEqual({ table: "pronunciation_sessions", method: "gt", args: ["created_at", "2026-11-05T00:30:00Z"] });
  });

  it("resumes an open session made for the same words instead of creating another", async () => {
    const open = { data: [{ id: "p-open", pronunciation_session_items: [{ vocabulary_item_id: "v-three" }] }], error: null };
    const { rpc } = fakeDb(evidence([open]), { list_roadmap_launch_states: graded });
    expect(await startPronunciationReview(user, "step-0")).toEqual({ pronunciationSessionId: "p-open", nextUrl: "/pronunciation/p-open", resumed: true });
    expect(rpc).not.toHaveBeenCalledWith("create_pronunciation_session", expect.anything());
  });

  it("refuses when no weak word is in the word bank, or when there is no suggestion", async () => {
    fakeDb({ ...evidence([]), vocabulary_items: [{ data: [], error: null }] }, { list_roadmap_launch_states: graded });
    await expect(startPronunciationReview(user, "step-0")).rejects.toMatchObject({ code: "NO_PRACTICE_ITEMS" });

    // One session with weak words is not a recurring weakness.
    fakeDb({ ...evidence([]), session_assessments: [{ data: [fine(source, "2026-11-05T01:00:00Z")], error: null }, { data: [], error: null }] },
      { list_roadmap_launch_states: graded });
    await expect(startPronunciationReview(user, "step-0")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("records the review on sync once a later session holding every word is completed", async () => {
    const completedSession = { data: [{ id: "p-done", pronunciation_session_items: [{ vocabulary_item_id: "v-three" }, { vocabulary_item_id: "v-other" }] }], error: null };
    const roadmapRow = { data: { id: "roadmap-1", goal_code: "DAILY_COMMUNICATION", content_level: "A1", minutes_per_day: 15, revision: 1, created_at: "2026-11-01T00:00:00Z" }, error: null };
    // The sync first checks that some pronunciation session was completed at all.
    const anyDone = { data: [{ id: "p-done" }], error: null };
    const withAnyDone = (sessions: Result) => { const base = evidence([sessions]); return { ...base, pronunciation_sessions: [anyDone, ...base.pronunciation_sessions] }; };
    const { rpc, calls } = fakeDb({ ...withAnyDone(completedSession), learner_roadmaps: [roadmapRow], learner_roadmap_steps: [{ data: [stepRow(0)], error: null }] }, {
      list_roadmap_launch_states: graded, complete_roadmap_pronunciation_review: { data: { recorded: true }, error: null },
    });
    expect((await syncCompletions(user)).updated).toBe(1);
    expect(rpc).toHaveBeenCalledWith("complete_roadmap_pronunciation_review", {
      p_user_id: user, p_step_id: "step-0", p_target_activity_id: "A1_GREETINGS_PRONUNCIATION", p_source_session_id: source,
      p_pronunciation_session_id: "p-done", p_item_ids: ["v-three"],
    });
    expect(calls).toContainEqual({ table: "pronunciation_sessions", method: "eq", args: ["status", "COMPLETED"] });

    // A completed session missing a word does not count.
    const partial = { data: [{ id: "p-part", pronunciation_session_items: [{ vocabulary_item_id: "v-other" }] }], error: null };
    const second = fakeDb({ ...withAnyDone(partial), learner_roadmaps: [roadmapRow], learner_roadmap_steps: [{ data: [stepRow(0)], error: null }] },
      { list_roadmap_launch_states: graded });
    expect((await syncCompletions(user)).updated).toBe(0);
    expect(second.rpc).not.toHaveBeenCalledWith("complete_roadmap_pronunciation_review", expect.anything());

    // No completed pronunciation session at all: the roadmap and the profile are not even read.
    const none = fakeDb({ learner_roadmaps: [roadmapRow] }, {});
    expect((await syncCompletions(user)).updated).toBe(0);
    expect(none.calls.some((call) => call.table === "learner_roadmaps" || call.table === "session_assessments")).toBe(false);
  });
});

import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { loadLearnerWeakness, referenceLevelOf } from "./weakness-repository";

type Result = { data: unknown; error: unknown };
type Call = { table: string; method: string; args: unknown[] };

function fakeDb(results: Record<string, Result[]>) {
  const calls: Call[] = [];
  const from = (table: string) => {
    const query: Record<string, unknown> = {};
    for (const method of ["select", "eq", "in", "or", "order", "limit"]) {
      query[method] = (...args: unknown[]) => { calls.push({ table, method, args }); return query; };
    }
    query.then = (onFulfilled: (value: Result) => unknown) => Promise.resolve(results[table]?.shift() ?? { data: [], error: null }).then(onFulfilled);
    return query;
  };
  return { db: { from } as unknown as SupabaseClient, calls };
}

const user = "user-1";
const criterion = (level: string, corrected: string | null = null) => ({
  summary: "Nhận xét.", level, example: corrected ? { original: "She go to work", corrected } : null,
});
const output = (grammarLevel: string) => ({
  overall_feedback: "Ổn.", strengths: [], improvements: [], next_steps: [], useful_phrase: "Well, ...", recommendation_tags: ["TRAVEL"],
  criteria: { fluency_coherence: criterion("A2"), lexical_resource: criterion("A2"), grammatical_range_accuracy: criterion(grammarLevel) },
});
const spokenWord = (text: string, accuracy: number) => ({ text, accuracy, syllables: [{ accuracy: 90, isMissing: false, isExtra: false }] });
const pronunciation = (...words: ReturnType<typeof spokenWord>[]) => ({
  provider: "azure", result: { schemaVersion: 1, languageCode: "en", overall: { accuracy: 80 }, words },
});
const wordResult = (accuracy: number) => ({ schemaVersion: 1, languageCode: "en", overall: { accuracy }, words: [{ text: "x", accuracy, syllables: [] }] });

describe("referenceLevelOf", () => {
  it("uses the CEFR level when set, else the lowest level of the band", () => {
    expect(referenceLevelOf({ current_level: "A2", level: "BEGINNER" })).toBe("A2");
    expect(referenceLevelOf({ current_level: null, level: "BEGINNER" })).toBe("A1");
    expect(referenceLevelOf({ level: "INTERMEDIATE" })).toBe("B1");
  });
});

describe("loadLearnerWeakness", () => {
  it("builds the profile from graded sessions, their pronunciation and word pronunciation sessions", async () => {
    const { db, calls } = fakeDb({
      session_assessments: [
        { data: [
          { session_id: "s1", raw_output: output("A1"), created_at: "2026-11-20T10:00:00.000Z" },
          { session_id: "s2", raw_output: output("A1"), created_at: "2026-11-19T10:00:00.000Z" },
        ], error: null },
        { data: [{ session_id: "old", raw_output: output("A2"), created_at: "2026-11-01T10:00:00.000Z" }], error: null },
      ],
      pronunciation_sessions: [{ data: [{
        id: "p1", completed_at: "2026-11-18T10:00:00.000Z",
        pronunciation_session_items: [
          { id: "i1", vocabulary_item_id: "v1", snapshot: { word: "three" } },
          { id: "i2", vocabulary_item_id: "v2", snapshot: { word: "bread" } },
        ],
      }], error: null }],
      session_questions: [{ data: [
        { session_id: "s1", user_answers: [{ transcripts: [{ pronunciation: pronunciation(spokenWord("three", 50), spokenWord("think", 60)) }] }] },
        { session_id: "s2", user_answers: { transcripts: { pronunciation: null } } },
      ], error: null }],
      pronunciation_attempts: [{ data: [
        { id: "a2", session_item_id: "i1", normalized_result: wordResult(60), completed_at: "2026-11-18T10:00:00.000Z" },
        { id: "a1", session_item_id: "i1", normalized_result: wordResult(95), completed_at: "2026-11-17T10:00:00.000Z" },
        { id: "a3", session_item_id: "i2", normalized_result: wordResult(70), completed_at: "2026-11-18T10:00:00.000Z" },
      ], error: null }],
    });

    const weakness = await loadLearnerWeakness(db, user, { referenceLevel: "A2", extraSpeakingSessionIds: ["old", "old"] });

    expect(weakness.profile.GRAMMAR).toMatchObject({ weak: true, hits: 2 });
    expect(weakness.profile.VOCABULARY.weak).toBe(false);
    expect(weakness.profile.PRONUNCIATION).toMatchObject({ weak: true, hits: 2 });
    expect(weakness.profile.PRONUNCIATION.weakSources.map((source) => source.id)).toEqual(["s1", "p1"]);
    expect(weakness.bySource.get("p1")![0].evidence).toEqual([
      { kind: "WEAK_WORD", word: "three", vocabularyItemId: "v1", reason: "OVERALL_ACCURACY" },
      { kind: "WEAK_WORD", word: "bread", vocabularyItemId: "v2", reason: "OVERALL_ACCURACY" },
    ]);
    expect(weakness.bySource.get("old")!.every((observation) => !observation.weak)).toBe(true);
    // s2 has no pronunciation analysis, so it gives no pronunciation observation.
    expect(weakness.bySource.get("s2")!.some((observation) => observation.skill === "PRONUNCIATION")).toBe(false);

    const recent = calls.filter((call) => call.table === "session_assessments");
    expect(recent).toContainEqual({ table: "session_assessments", method: "limit", args: [5] });
    expect(recent).toContainEqual({ table: "session_assessments", method: "or", args: ["session_kind.is.null,session_kind.neq.QUICK_CHECK", { referencedTable: "practice_sessions" }] });
    expect(recent.filter((call) => call.method === "eq" && call.args[0] === "practice_sessions.user_id")).toHaveLength(2);
    expect(recent).toContainEqual({ table: "session_assessments", method: "in", args: ["session_id", ["old"]] });
    expect(calls).toContainEqual({ table: "pronunciation_sessions", method: "eq", args: ["user_id", user] });
    expect(calls).toContainEqual({ table: "pronunciation_sessions", method: "limit", args: [5] });
    expect(calls.find((call) => call.table === "session_questions" && call.method === "select")!.args[0])
      .toContain("pronunciation:provider_metadata->pronunciation");
  });

  it("skips follow-up queries without sources and fails on a query error", async () => {
    const empty = fakeDb({});
    const weakness = await loadLearnerWeakness(empty.db, user, { referenceLevel: "A1" });
    expect(weakness.bySource.size).toBe(0);
    expect(empty.calls.some((call) => call.table === "session_questions" || call.table === "pronunciation_attempts")).toBe(false);

    const failing = fakeDb({ session_assessments: [{ data: null, error: { message: "boom" } }] });
    await expect(loadLearnerWeakness(failing.db, user, { referenceLevel: "A1" })).rejects.toThrow("Unable to load learner weaknesses.");
  });
});

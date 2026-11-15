import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSupabaseAdminClient } = vi.hoisted(() => ({ getSupabaseAdminClient: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("../../lib/supabase/server", () => ({ getSupabaseAdminClient }));

import { loadPublishedLessons, markLearned } from "./repository";

type Result = { data: unknown; error: unknown };

/** A tiny fake: each table answers maybeSingle / await from a queue, and records filters and upserts. */
function fakeDb(answers: Record<string, Result[]>) {
  const calls: { table: string; method: string; args: unknown[] }[] = [];
  const from = (table: string) => {
    const next = () => answers[table]?.shift() ?? { data: null, error: null };
    const query: Record<string, unknown> = {};
    for (const method of ["select", "eq", "in", "order"]) {
      query[method] = (...args: unknown[]) => { calls.push({ table, method, args }); return query; };
    }
    query.maybeSingle = async () => next();
    query.upsert = async (...args: unknown[]) => { calls.push({ table, method: "upsert", args }); return { error: null }; };
    query.then = (resolve: (value: Result) => void) => resolve(next());
    return query;
  };
  getSupabaseAdminClient.mockReturnValue({ from });
  return calls;
}

const published = { id: "g1", slug: "present-simple", title: "T", explanation: "x", patterns: [], common_mistakes: [], quiz: [], speaking_prompt: null, cefr_level: "A1", tags: [], status: "PUBLISHED", version: 3 };

beforeEach(() => vi.clearAllMocks());

describe("grammar repository", () => {
  it("marks only a PUBLISHED lesson, once, at its current version", async () => {
    const calls = fakeDb({
      grammar_items: [{ data: published, error: null }],
      grammar_progress: [{ data: { learned_at: "2026-11-15T10:00:00Z" }, error: null }],
    });
    expect(await markLearned("u1", "g1")).toEqual({ learnedAt: "2026-11-15T10:00:00Z" });
    expect(calls).toContainEqual({ table: "grammar_items", method: "eq", args: ["status", "PUBLISHED"] });
    const upsert = calls.find((call) => call.method === "upsert")!;
    expect(upsert.args).toEqual([
      { user_id: "u1", grammar_item_id: "g1", item_version: 3 },
      { onConflict: "user_id,grammar_item_id", ignoreDuplicates: true },
    ]);
  });

  it("refuses a draft, hidden or unknown lesson without writing", async () => {
    const calls = fakeDb({ grammar_items: [{ data: null, error: null }] });
    expect(await markLearned("u1", "g1")).toBeNull();
    expect(calls.some((call) => call.method === "upsert")).toBe(false);
  });

  it("loads published lessons as snapshots keyed by slug", async () => {
    const calls = fakeDb({ grammar_items: [{ data: [published], error: null }] });
    const lessons = await loadPublishedLessons(["present-simple", "present-simple"]);
    expect(lessons.get("present-simple")).toMatchObject({ itemId: "g1", version: 3, title: "T" });
    expect(calls).toContainEqual({ table: "grammar_items", method: "in", args: ["slug", ["present-simple"]] });
  });
});

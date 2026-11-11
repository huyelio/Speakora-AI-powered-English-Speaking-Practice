import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSupabaseAdminClient, rpc } = vi.hoisted(() => ({ getSupabaseAdminClient: vi.fn(), rpc: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("../../lib/supabase/server", () => ({ getSupabaseAdminClient }));

import { AdminError } from "./errors";
import { getLearner, listLearners, lockLearner, unlockLearner } from "./learners";
import { readLearnerFilters } from "./learners-filters";
import { createTopic, getTopic, setTopicActive } from "./topics";
import { readVocabularyFilters } from "./vocabulary/filters";
import { listWords, updateWord } from "./vocabulary/repository";

type Query = Record<string, ReturnType<typeof vi.fn>>;
function chain(result: unknown): Query {
  const query: Query = {};
  for (const name of ["select", "eq", "is", "or", "order", "in"]) query[name] = vi.fn(() => query);
  query.range = vi.fn().mockResolvedValue(result);
  return query;
}

beforeEach(() => vi.clearAllMocks());

describe("topics repository", () => {
  it("creates through the audited RPC and maps a missing topic to its own 404 message", async () => {
    getSupabaseAdminClient.mockReturnValue({ rpc });
    rpc.mockResolvedValueOnce({ data: { id: "t1" }, error: null });
    await createTopic("admin-1", { modeId: "m1", slug: "travel", name: "Travel", description: null, difficulty: null, isActive: false });
    expect(rpc).toHaveBeenCalledWith("admin_save_topic", { p_actor: "admin-1", p_topic_id: null, p_fields: { name: "Travel", description: null, difficulty_level: null, mode_id: "m1", slug: "travel", is_active: false } });

    rpc.mockResolvedValueOnce({ data: null, error: { message: "NOT_FOUND" } });
    await expect(setTopicActive("admin-1", "t9", true)).rejects.toMatchObject({ status: 404, message: "Không tìm thấy chủ đề." });

    rpc.mockResolvedValueOnce({ data: [{ id: "t1", name: "Travel", slug: "travel", is_active: true }], error: null });
    await expect(getTopic("t2")).rejects.toBeInstanceOf(AdminError);
  });
});

describe("vocabulary repository", () => {
  it("maps filters onto the query, including words without a CEFR label", async () => {
    const query = chain({ data: [], error: null, count: 0 });
    getSupabaseAdminClient.mockReturnValue({ from: vi.fn(() => query) });
    await listWords(readVocabularyFilters(new URLSearchParams("cefr=NONE&status=ARCHIVED&q=pass&page=2")));
    expect(query.is).toHaveBeenCalledWith("cefr_level", null);
    expect(query.eq).toHaveBeenCalledWith("status", "ARCHIVED");
    expect(query.or).toHaveBeenCalledWith("word.ilike.*pass*,meaning_vi.ilike.*pass*");
    expect(query.range).toHaveBeenCalledWith(25, 49);
  });

  it("passes the loaded updated_at and maps a conflict to 409", async () => {
    getSupabaseAdminClient.mockReturnValue({ rpc });
    rpc.mockResolvedValue({ data: null, error: { message: "VERSION_CONFLICT" } });
    const input = { topicId: "t", word: "w", meaningVi: "m", definitionEn: null, exampleSentence: "e", pronunciationIpa: null, level: "BEGINNER", cefrLevel: null, expectedUpdatedAt: "2026-11-04T10:00:00Z" };
    await expect(updateWord("admin-1", "w1", input)).rejects.toMatchObject({ code: "VERSION_CONFLICT", status: 409 });
    expect(rpc).toHaveBeenCalledWith("admin_save_vocabulary_item", expect.objectContaining({ p_item_id: "w1", p_expected_updated_at: "2026-11-04T10:00:00Z" }));
  });
});

describe("learners repository", () => {
  beforeEach(() => getSupabaseAdminClient.mockReturnValue({ rpc }));

  it("pages the list and maps rows", async () => {
    rpc.mockResolvedValue({ data: { total: 1, items: [{ id: "u1", email: "a@b.c", created_at: "x", xp: 35, is_admin: false, onboarded: true, locked_at: "y", lock_reason: "spam" }] }, error: null });
    const result = await listLearners(readLearnerFilters(new URLSearchParams("status=LOCKED&page=3")));
    expect(rpc).toHaveBeenCalledWith("admin_list_learners", { p_q: null, p_status: "LOCKED", p_limit: 25, p_offset: 50 });
    expect(result.items[0]).toMatchObject({ email: "a@b.c", xp: 35, lockReason: "spam" });
  });

  it("maps the lock rules to 409 with readable messages", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: "CANNOT_LOCK_ADMIN" } });
    await expect(lockLearner("admin-1", "u2", "reason")).rejects.toMatchObject({ code: "CANNOT_LOCK_ADMIN", status: 409 });
    rpc.mockResolvedValueOnce({ data: null, error: { message: "NOT_LOCKED" } });
    await expect(unlockLearner("admin-1", "u2")).rejects.toMatchObject({ code: "NOT_LOCKED", status: 409 });
    rpc.mockResolvedValueOnce({ data: null, error: { message: "NOT_FOUND" } });
    await expect(getLearner("u9")).rejects.toMatchObject({ status: 404, message: "Không tìm thấy người học." });
  });
});

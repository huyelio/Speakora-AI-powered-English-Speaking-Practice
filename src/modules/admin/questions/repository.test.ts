import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSupabaseAdminClient, rpc } = vi.hoisted(() => ({ getSupabaseAdminClient: vi.fn(), rpc: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("../../../lib/supabase/server", () => ({ getSupabaseAdminClient }));

import { AdminError } from "../errors";
import { readQuestionFilters } from "./filters";
import { getQuestion, listQuestions, setQuestionStatus, updateQuestion } from "./repository";

type Query = Record<string, ReturnType<typeof vi.fn>>;

function chain(result: unknown): Query {
  const query: Query = {};
  for (const name of ["select", "eq", "or", "order", "in"]) query[name] = vi.fn(() => query);
  query.range = vi.fn().mockResolvedValue(result);
  query.maybeSingle = vi.fn().mockResolvedValue(result);
  // Awaiting the builder itself (count queries) resolves to the result too.
  query.then = vi.fn((resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve));
  return query;
}

const reference = {
  modes: [{ id: "mode-ielts", code: "IELTS", name: "IELTS" }],
  questionTypes: [],
  topics: [],
};

const row = { id: "q1", code: "IELTS_A", mode_id: "mode-ielts", question_type_id: "t1", topic_id: null, prompt_text: "Hi", difficulty_level: "BEGINNER", status: "ACTIVE", version: 2, updated_at: "2026-11-04T00:00:00Z" };

describe("admin question repository", () => {
  beforeEach(() => vi.clearAllMocks());

  it("maps filters onto the query and pages with an exact count", async () => {
    const query = chain({ data: [row], error: null, count: 51 });
    getSupabaseAdminClient.mockReturnValue({ from: vi.fn(() => query) });
    const result = await listQuestions(readQuestionFilters(new URLSearchParams("mode=IELTS&status=ARCHIVED&q=work&page=3")), reference);

    expect(query.select).toHaveBeenCalledWith(expect.stringContaining("prompt_text"), { count: "exact" });
    expect(query.eq).toHaveBeenCalledWith("mode_id", "mode-ielts");
    expect(query.eq).toHaveBeenCalledWith("status", "ARCHIVED");
    expect(query.or).toHaveBeenCalledWith("code.ilike.*work*,prompt_text.ilike.*work*");
    expect(query.range).toHaveBeenCalledWith(50, 74);
    expect(result).toEqual({ items: [expect.objectContaining({ id: "q1", code: "IELTS_A", version: 2 })], total: 51, page: 3, pageSize: 25 });
  });

  it("returns nothing for a mode that is not in the reference data", async () => {
    const query = chain({ data: [row], error: null, count: 1 });
    getSupabaseAdminClient.mockReturnValue({ from: vi.fn(() => query) });
    const result = await listQuestions(readQuestionFilters(new URLSearchParams("mode=TOEIC")), reference);
    expect(result.total).toBe(0);
    expect(query.range).not.toHaveBeenCalled();
  });

  it("raises 404 for a missing question and reports how many sessions used it", async () => {
    const questions = chain({ data: null, error: null });
    const usage = chain({ count: 7, error: null });
    getSupabaseAdminClient.mockReturnValue({ from: vi.fn((table: string) => table === "questions" ? questions : usage) });
    await expect(getQuestion("q1")).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });

    questions.maybeSingle.mockResolvedValue({ data: { ...row, question_prompt_items: [{ item_type: "BULLET", content: "b", sequence_no: 2 }, { item_type: "BULLET", content: "a", sequence_no: 1 }] }, error: null });
    const loaded = await getQuestion("q1");
    expect(loaded.usage.sessionCount).toBe(7);
    expect(loaded.question.promptItems.map((item) => item.content)).toEqual(["a", "b"]);
  });

  it("passes the expected version to the RPC and maps a conflict to 409", async () => {
    getSupabaseAdminClient.mockReturnValue({ rpc });
    rpc.mockResolvedValue({ data: null, error: { message: "VERSION_CONFLICT" } });
    const input = { questionTypeId: "t1", topicId: null, promptText: "Hi", instructionText: null, prepSeconds: null, answerSeconds: null, replayLimit: null, difficulty: "BEGINNER", promptItems: [], expectedVersion: 2 };
    const error = await updateQuestion("admin-1", "q1", input).catch((caught) => caught);
    expect(error).toBeInstanceOf(AdminError);
    expect(error).toMatchObject({ code: "VERSION_CONFLICT", status: 409 });
    expect(rpc).toHaveBeenCalledWith("admin_save_question", expect.objectContaining({ p_actor: "admin-1", p_question_id: "q1", p_expected_version: 2 }));
  });

  it("changes status through the audited RPC", async () => {
    getSupabaseAdminClient.mockReturnValue({ rpc });
    rpc.mockResolvedValue({ data: { ...row, status: "ARCHIVED", prompt_items: [] }, error: null });
    const question = await setQuestionStatus("admin-1", "q1", "ARCHIVED");
    expect(rpc).toHaveBeenCalledWith("admin_set_question_status", { p_actor: "admin-1", p_question_id: "q1", p_status: "ARCHIVED" });
    expect(question.status).toBe("ARCHIVED");
  });
});

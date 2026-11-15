import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSupabaseAdminClient, rpc } = vi.hoisted(() => ({ getSupabaseAdminClient: vi.fn(), rpc: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("../../../lib/supabase/server", () => ({ getSupabaseAdminClient }));

import { readGrammarFilters } from "./filters";
import { readUpdateGrammar } from "./input";
import { deleteGrammar, listGrammar, setGrammarStatus, updateGrammar } from "./repository";

type Query = Record<string, ReturnType<typeof vi.fn>>;
function chain(result: unknown): Query {
  const query: Query = {};
  for (const name of ["select", "eq", "or", "order"]) query[name] = vi.fn(() => query);
  query.range = vi.fn().mockResolvedValue(result);
  return query;
}

const row = { id: "g1", slug: "present-simple", title: "Hiện tại đơn", explanation: "x", patterns: [], common_mistakes: [], quiz: [], speaking_prompt: null, cefr_level: "A1", tags: [], status: "DRAFT", version: 2 };

beforeEach(() => vi.clearAllMocks());

describe("grammar admin repository", () => {
  it("maps filters onto the query", async () => {
    const query = chain({ data: [row], error: null, count: 1 });
    getSupabaseAdminClient.mockReturnValue({ from: vi.fn(() => query) });
    const result = await listGrammar(readGrammarFilters(new URLSearchParams("cefr=a1&status=published&q=simple&page=2")));
    expect(query.eq).toHaveBeenCalledWith("cefr_level", "A1");
    expect(query.eq).toHaveBeenCalledWith("status", "PUBLISHED");
    expect(query.or).toHaveBeenCalledWith("title.ilike.*simple*,slug.ilike.*simple*");
    expect(query.range).toHaveBeenCalledWith(25, 49);
    expect(result.items[0]).toMatchObject({ itemId: "g1", slug: "present-simple", version: 2 });
  });

  it("sends the expected version and turns database codes into admin errors", async () => {
    getSupabaseAdminClient.mockReturnValue({ rpc });
    const input = readUpdateGrammar({ title: "T", cefrLevel: "A1", expectedVersion: 2 });

    rpc.mockResolvedValueOnce({ data: null, error: { message: "VERSION_CONFLICT" } });
    await expect(updateGrammar("admin-1", "g1", input)).rejects.toMatchObject({ code: "VERSION_CONFLICT", status: 409 });
    expect(rpc).toHaveBeenCalledWith("admin_save_grammar_item", expect.objectContaining({ p_item_id: "g1", p_expected_version: 2 }));

    rpc.mockResolvedValueOnce({ data: null, error: { message: "INVALID_INPUT" } });
    await expect(setGrammarStatus("admin-1", "g1", "PUBLISHED")).rejects.toMatchObject({ status: 400, message: expect.stringContaining("Để xuất bản") });

    rpc.mockResolvedValueOnce({ data: null, error: { message: "IN_USE" } });
    await expect(deleteGrammar("admin-1", "g1")).rejects.toMatchObject({ code: "IN_USE", status: 409, message: expect.stringContaining("Hãy ẩn bài") });
  });
});

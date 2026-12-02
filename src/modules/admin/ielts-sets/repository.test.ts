import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSupabaseAdminClient, rpc } = vi.hoisted(() => ({ getSupabaseAdminClient: vi.fn(), rpc: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("../../../lib/supabase/server", () => ({ getSupabaseAdminClient }));

import { readIeltsSetFilters } from "./filters";
import { readUpdateIeltsSet } from "./input";
import { getIeltsSet, listIeltsClusters, listIeltsSets, setIeltsSetStatus, updateIeltsSet } from "./repository";

type Query = Record<string, ReturnType<typeof vi.fn>>;
function chain(terminal: string, result: unknown): Query {
  const query: Query = {};
  for (const name of ["select", "eq", "or", "order", "in", "range", "maybeSingle"]) query[name] = vi.fn(() => query);
  query[terminal] = vi.fn().mockResolvedValue(result);
  return query;
}

const group = "7a2d4b9e-1c3a-4d5e-8f70-123456789abc";
const otherGroup = "8b2d4b9e-1c3a-4d5e-8f70-123456789abc";

beforeEach(() => vi.clearAllMocks());

describe("IELTS set admin repository", () => {
  it("lists sets with their cue card and Part 1 count", async () => {
    const query = chain("range", {
      data: [{ id: "s1", code: "IELTS_T01", title: "T01", status: "PUBLISHED", updated_at: "2026-12-02", ielts_test_set_groups: [
        { part: "PART_1", question_groups: { title: "Work" } }, { part: "PART_1", question_groups: { title: "Teachers" } },
        { part: "PART_2_3", question_groups: [{ title: "Describe a skill." }] },
      ] }],
      error: null, count: 1,
    });
    getSupabaseAdminClient.mockReturnValue({ from: vi.fn(() => query) });
    const result = await listIeltsSets(readIeltsSetFilters(new URLSearchParams("status=published&q=t01")));
    expect(query.eq).toHaveBeenCalledWith("status", "PUBLISHED");
    expect(query.or).toHaveBeenCalledWith("code.ilike.*t01*,title.ilike.*t01*");
    expect(result.items[0]).toMatchObject({ code: "IELTS_T01", part1Count: 2, cueCard: "Describe a skill." });
  });

  it("loads a set with clusters in order and questions in group order", async () => {
    const setQuery = chain("maybeSingle", {
      data: { id: "s1", code: "IELTS_T01", title: "T01", status: "DRAFT", version: 2, updated_at: "x", ielts_test_set_groups: [
        { part: "PART_2_3", sequence_no: 2, question_groups: { id: "g2", code: "IELTS_T01_P23", title: "Cue", questions: [
          { id: "q3", code: "IELTS_T01_P3_001", prompt_text: "Why?", status: "REVIEW", sequence_in_group: 2, question_types: { code: "IELTS_PART_3" }, topics: { name: "Skills" } },
          { id: "q2", code: "IELTS_T01_P2_001", prompt_text: "Describe.", status: "REVIEW", sequence_in_group: 1, question_types: { code: "IELTS_PART_2_CUE_CARD" }, topics: null },
        ] } },
        { part: "PART_1", sequence_no: 1, question_groups: { id: "g1", code: "IELTS_T01_P1_WORK", title: "Work", questions: [] } },
      ] },
      error: null,
    });
    const countQuery = chain("eq", { count: 4, error: null });
    getSupabaseAdminClient.mockReturnValue({ from: vi.fn((table: string) => (table === "ielts_test_sets" ? setQuery : countQuery)) });
    const set = await getIeltsSet("s1");
    expect(set.sessions).toBe(4);
    expect(set.clusters.map((cluster) => cluster.code)).toEqual(["IELTS_T01_P1_WORK", "IELTS_T01_P23"]);
    expect(set.clusters[1].questions.map((question) => question.code)).toEqual(["IELTS_T01_P2_001", "IELTS_T01_P3_001"]);
    expect(set.clusters[1].questions[1]).toMatchObject({ type: "IELTS_PART_3", topicName: "Skills" });
  });

  it("maps clusters to parts with the sets that use them", async () => {
    const query = chain("order", { data: [
      { id: "g1", code: "C1", title: "Work", group_type: "TOPIC_SET", topics: { name: "Work" }, questions: [{ id: "a" }, { id: "b" }], ielts_test_set_groups: [{ test_set_id: "s1", ielts_test_sets: { code: "IELTS_T01" } }] },
      { id: "g2", code: "C2", title: "Cue", group_type: "CUE_CARD_SET", topics: null, questions: [], ielts_test_set_groups: [] },
    ], error: null });
    getSupabaseAdminClient.mockReturnValue({ from: vi.fn(() => query) });
    const clusters = await listIeltsClusters();
    expect(query.eq).toHaveBeenCalledWith("practice_modes.code", "IELTS");
    expect(clusters).toEqual([
      { groupId: "g1", code: "C1", title: "Work", part: "PART_1", topicName: "Work", questions: 2, usedBy: [{ setId: "s1", code: "IELTS_T01" }] },
      { groupId: "g2", code: "C2", title: "Cue", part: "PART_2_3", topicName: null, questions: 0, usedBy: [] },
    ]);
  });

  it("sends the expected version and turns database codes into admin errors", async () => {
    getSupabaseAdminClient.mockReturnValue({ rpc });
    const input = readUpdateIeltsSet({ title: "T", part1: [{ groupId: group }], part23: { groupId: otherGroup }, expectedVersion: 2 });
    for (const [code, status] of [["VERSION_CONFLICT", 409], ["CLUSTER_LIMIT", 409], ["CLUSTER_IN_USE", 409], ["NOT_PUBLISHABLE", 409]] as const) {
      rpc.mockResolvedValueOnce({ data: null, error: { message: code } });
      await expect(updateIeltsSet("admin-1", "s1", input)).rejects.toMatchObject({ code, status });
    }
    expect(rpc).toHaveBeenCalledWith("admin_save_ielts_test_set", {
      p_actor: "admin-1", p_set_id: "s1", p_expected_version: 2,
      p_fields: { title: "T", part1: [{ group_id: group }], part23: { group_id: otherGroup } },
    });
    rpc.mockResolvedValueOnce({ data: { id: "s1", code: "IELTS_T01", title: "T", status: "PUBLISHED", version: 2 }, error: null });
    await expect(setIeltsSetStatus("admin-1", "s1", "PUBLISHED")).resolves.toMatchObject({ status: "PUBLISHED" });
  });
});

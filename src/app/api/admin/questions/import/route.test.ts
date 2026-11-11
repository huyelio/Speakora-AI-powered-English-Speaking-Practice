import { beforeEach, describe, expect, it, vi } from "vitest";

const { checkAdmin, rpc, existingQuestions } = vi.hoisted(() => ({
  checkAdmin: vi.fn(),
  rpc: vi.fn(),
  existingQuestions: [] as Record<string, unknown>[],
}));

vi.mock("server-only", () => ({}));
vi.mock("../../../../../modules/admin/auth", () => ({ checkAdmin }));
vi.mock("../../../../../modules/admin/questions/repository", () => ({
  getQuestionReference: vi.fn(async () => ({
    modes: [{ id: "m1", code: "IELTS", name: "IELTS" }],
    questionTypes: [{ id: "t1", modeId: "m1", code: "IELTS_PART_1", name: "Part 1" }],
    topics: [{ id: "tp1", modeId: "m1", slug: "work", name: "Work", isActive: true }],
  })),
}));
vi.mock("../../../../../lib/supabase/server", () => ({
  getSupabaseAdminClient: () => ({
    rpc,
    from: () => {
      const query = { select: () => query, eq: () => query, in: async () => ({ data: existingQuestions, error: null }) };
      return query;
    },
  }),
}));

import { hashImportFile } from "../../../../../modules/admin/questions/import";
import { POST } from "./route";

const header = "code,mode,type,topic,prompt,difficulty";
const valid = [header, "IELTS_A,IELTS,IELTS_PART_1,work,New?,BEGINNER", "IELTS_B,IELTS,IELTS_PART_1,work,Edited?,BEGINNER", "IELTS_C,IELTS,IELTS_PART_1,work,Same?,BEGINNER"].join("\n");

function stored(code: string, prompt: string) {
  return {
    code, mode_id: "m1", question_type_id: "t1", topic_id: "tp1", group_id: null, prompt_text: prompt, instruction_text: null,
    prep_seconds: null, answer_seconds: null, replay_limit: null, difficulty_level: "BEGINNER", sequence_in_group: null,
    status: "ARCHIVED", question_prompt_items: [],
  };
}

function upload(text: string, fields: Record<string, string | string[]> = {}, name = "a.csv") {
  const form = new FormData();
  form.set("file", new File([text], name, { type: "text/csv" }));
  for (const [key, value] of Object.entries(fields)) for (const item of [value].flat()) form.append(key, item);
  return new Request("http://localhost/api/admin/questions/import", { method: "POST", body: form });
}

const hash = (text: string) => hashImportFile({ name: "a.csv", text });

describe("POST /api/admin/questions/import", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    existingQuestions.splice(0, existingQuestions.length, stored("IELTS_B", "Original?"), stored("IELTS_C", "Same?"));
    checkAdmin.mockResolvedValue({ kind: "admin", admin: { userId: "admin-1" } });
    rpc.mockResolvedValue({ data: { inserted: 1, updated: 1, skipped: 0, topics_created: 0 }, error: null });
  });

  it("is closed to learners", async () => {
    checkAdmin.mockResolvedValue({ kind: "forbidden" });
    expect((await POST(upload(valid))).status).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects a file over 1 MB with 413 and a non-CSV with 400", async () => {
    expect((await POST(upload("x".repeat(1_000_001)))).status).toBe(413);
    expect((await POST(upload(valid, {}, "a.txt"))).status).toBe(400);
  });

  it("refuses a file that differs from the previewed one", async () => {
    const response = await POST(upload(valid, { fileHash: "something-else" }));
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "FILE_CHANGED" } });
  });

  it("re-validates on commit and refuses a file with errors", async () => {
    const broken = `${valid}\nIELTS_D,IELTS,TOEIC_EXPRESS_OPINION,work,Hi,BEGINNER`;
    const response = await POST(upload(broken, { fileHash: hash(broken) }));
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ error: { code: "IMPORT_INVALID", details: { summary: { error: 1 } } } });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("only overwrites codes the preview marked as changed", async () => {
    expect((await POST(upload(valid, { fileHash: hash(valid), overwriteCodes: ["IELTS_C"] }))).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();

    const response = await POST(upload(valid, { fileHash: hash(valid), overwriteCodes: ["IELTS_B"] }));
    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("admin_import_questions", expect.objectContaining({
      p_actor: "admin-1",
      p_overwrite_codes: ["IELTS_B"],
      p_rows: expect.arrayContaining([expect.objectContaining({ code: "IELTS_A" }), expect.objectContaining({ code: "IELTS_B", prompt: "Edited?" })]),
    }));
  });
});

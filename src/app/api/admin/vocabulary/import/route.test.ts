import { beforeEach, describe, expect, it, vi } from "vitest";

const { checkAdmin, rpc } = vi.hoisted(() => ({ checkAdmin: vi.fn(), rpc: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("../../../../../modules/admin/auth", () => ({ checkAdmin }));
vi.mock("../../../../../lib/supabase/server", () => ({
  getSupabaseAdminClient: () => ({
    rpc,
    from: (table: string) => {
      const result = table === "practice_modes"
        ? { data: { id: "mode-general" }, error: null }
        : table === "topics"
          ? { data: [{ id: "t-travel", slug: "travel", name: "Travel", is_active: true }], error: null }
          : { data: [{ source: "csv", source_ref: "2", topic_id: "t-travel", word: "old", meaning_vi: "nghĩa", definition_en: null, example_sentence: "Example.", pronunciation_ipa: null, level: "BEGINNER", cefr_level: null, status: "ACTIVE" }], error: null };
      const query = { select: () => query, eq: () => query, order: async () => result, maybeSingle: async () => result, in: async () => result };
      return query;
    },
  }),
}));

import { hashVocabularyFile } from "../../../../../modules/admin/vocabulary/import";
import { POST } from "./route";

const line = (ref: string, word: string, extra: Record<string, unknown> = {}) => JSON.stringify({ word, meaning_vi: "nghĩa", example_sentence: "Example.", level: "BEGINNER", topic_slug: "travel", source: "csv", source_ref: ref, ...extra });
const valid = [line("1", "new"), line("2", "changed")].join("\n");
const hash = (text: string) => hashVocabularyFile({ name: "w.jsonl", text });

function upload(text: string, fields: Record<string, string | string[]> = {}, name = "w.jsonl") {
  const form = new FormData();
  form.set("file", new File([text], name));
  for (const [key, value] of Object.entries(fields)) for (const item of [value].flat()) form.append(key, item);
  return new Request("http://localhost/api/admin/vocabulary/import", { method: "POST", body: form });
}

describe("POST /api/admin/vocabulary/import", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    checkAdmin.mockResolvedValue({ kind: "admin", admin: { userId: "admin-1" } });
    rpc.mockResolvedValue({ data: { inserted: 1, updated: 1, skipped: 0 }, error: null });
  });

  it("rejects an oversized file, a non-JSONL file and a file that differs from the preview", async () => {
    expect((await POST(upload("x".repeat(2_000_001)))).status).toBe(413);
    expect((await POST(upload(valid, {}, "w.csv"))).status).toBe(400);
    expect((await POST(upload(valid, { fileHash: "other" }))).status).toBe(409);
  });

  it("re-validates on commit and refuses a file with errors", async () => {
    const broken = `${valid}\n${line("3", "bad", { level: "EASY" })}`;
    expect((await POST(upload(broken, { fileHash: hash(broken) }))).status).toBe(422);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("only overwrites keys the preview marked as changed", async () => {
    expect((await POST(upload(valid, { fileHash: hash(valid), overwriteCodes: ["csv::1"] }))).status).toBe(400);
    const response = await POST(upload(valid, { fileHash: hash(valid), overwriteCodes: ["csv::2"] }));
    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("admin_import_vocabulary", expect.objectContaining({ p_actor: "admin-1", p_overwrite_keys: ["csv::2"] }));
  });
});

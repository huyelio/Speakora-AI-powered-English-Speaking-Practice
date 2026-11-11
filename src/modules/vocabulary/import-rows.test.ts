import { describe, expect, it } from "vitest";
import { cefrMatchesLevel, validateImportRow, validateJsonl } from "./import-rows";

const generalModeId = "mode-general";
const topic = { id: "topic-work", slug: "work", is_active: true, mode_id: generalModeId };
const hidden = { id: "topic-new", slug: "new-topic", is_active: false, mode_id: generalModeId };
const ielts = { id: "topic-ielts", slug: "hometown", is_active: true, mode_id: "mode-ielts" };
const topicById = new Map([[topic.id, topic]]);
const topicBySlug = new Map([[topic.slug, topic]]);
const row = (extra: Record<string, unknown> = {}) => ({
  word: "deadline", meaning_vi: "hạn chót", example_sentence: "We have a deadline.", level: "INTERMEDIATE",
  topic_slug: "work", source: "mvp-sample", source_ref: "work:deadline:1", ...extra,
});

describe("validateImportRow", () => {
  it("accepts a row mapped by topic_slug", () => {
    expect(validateImportRow(row(), topicById, topicBySlug, generalModeId)).toEqual({ errors: [], topicId: "topic-work" });
  });

  it("rejects an unknown CEFR label and a label outside its level", () => {
    expect(validateImportRow(row({ cefr_level: "D1" }), topicById, topicBySlug, generalModeId).errors).toContain("cefr_level must be A1, A2, B1, B2, C1, or C2");
    expect(validateImportRow(row({ cefr_level: "A1" }), topicById, topicBySlug, generalModeId).errors).toContain("cefr_level A1 does not match level INTERMEDIATE");
  });

  it("rejects inactive or non-general topics for the CLI, but allows hidden General topics for the admin import", () => {
    const byId = new Map([[hidden.id, hidden], [ielts.id, ielts]]);
    expect(validateImportRow(row({ topic_slug: undefined, topic_id: hidden.id }), byId, new Map(), generalModeId).errors.length).toBeGreaterThan(0);
    expect(validateImportRow(row({ topic_slug: undefined, topic_id: hidden.id }), byId, new Map(), generalModeId, { requireActiveTopic: false }).errors).toEqual([]);
    expect(validateImportRow(row({ topic_slug: undefined, topic_id: ielts.id }), byId, new Map(), generalModeId, { requireActiveTopic: false }).errors)
      .toEqual(["topic hometown is not a General topic"]);
  });
});

describe("validateJsonl", () => {
  it("reports every bad line with its number, including duplicates and broken JSON", () => {
    const text = [
      JSON.stringify(row()),
      "",
      "{not json",
      JSON.stringify(row({ word: "", level: "EASY", source_ref: "work:bad:3" })),
      JSON.stringify(row({ word: "again" })),
      JSON.stringify(row({ source_ref: "work:x:2", cefr_level: "B2", definition_en: "  " })),
    ].join("\n");
    const { records, errors } = validateJsonl(text, [topic], generalModeId);
    expect(records.map((record) => [record.line, record.sourceRef, record.cefrLevel, record.definitionEn])).toEqual([[1, "work:deadline:1", null, null], [6, "work:x:2", "B2", null]]);
    expect(errors.map((error) => error.line)).toEqual([3, 4, 5]);
    expect(errors[1].errors).toEqual(["word is required", "level must be BEGINNER, INTERMEDIATE, or ADVANCED"]);
    expect(errors[2].errors[0]).toMatch(/duplicate source\/source_ref in file \(first seen at line 1\)/);
  });
});

describe("cefrMatchesLevel", () => {
  it("mirrors the database check", () => {
    expect(cefrMatchesLevel("BEGINNER", "A2")).toBe(true);
    expect(cefrMatchesLevel("BEGINNER", "B1")).toBe(false);
    expect(cefrMatchesLevel("ADVANCED", null)).toBe(true);
  });
});

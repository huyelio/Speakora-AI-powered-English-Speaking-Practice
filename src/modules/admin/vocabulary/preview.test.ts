import { describe, expect, it } from "vitest";
import { validateJsonl } from "../../vocabulary/import-rows";
import { canCommit } from "../questions/preview";
import { buildVocabularyPreview, toVocabularyRows, type ExistingWord } from "./preview";

const modeId = "mode-general";
const topics = [{ id: "t-travel", slug: "travel", is_active: true, mode_id: modeId }, { id: "t-new", slug: "new-topic", is_active: false, mode_id: modeId }];
const line = (ref: string, extra: Record<string, unknown> = {}) => JSON.stringify({
  word: `word-${ref}`, meaning_vi: "nghĩa", example_sentence: "Example.", level: "BEGINNER", topic_slug: "travel", source: "csv", source_ref: ref, ...extra,
});
const existingWord = (word: string, extra: Partial<ExistingWord> = {}): ExistingWord => ({
  topicSlug: "travel", word, meaningVi: "nghĩa", definitionEn: null, exampleSentence: "Example.", pronunciationIpa: null, level: "BEGINNER", cefrLevel: "A1", status: "ARCHIVED", ...extra,
});

function preview(text: string, existing: [string, ExistingWord][] = []) {
  const { records, errors } = validateJsonl(text, topics, modeId, { requireActiveTopic: false });
  return {
    records,
    preview: buildVocabularyPreview({
      fileName: "words.jsonl", fileHash: "h", records, errors, existing: new Map(existing),
      topicSlugById: new Map(topics.map((topic) => [topic.id, topic.slug])),
    }),
  };
}

describe("buildVocabularyPreview", () => {
  it("classifies lines by source::source_ref and keeps line numbers", () => {
    const { preview: result } = preview([line("1"), line("2", { meaning_vi: "nghĩa mới" }), line("3"), line("4", { level: "EASY" }), line("5", { topic_slug: "new-topic" })].join("\n"), [
      ["csv::2", existingWord("word-2")],
      ["csv::3", existingWord("word-3")],
    ]);
    expect(result.rows.map((row) => [row.row, row.code, row.kind])).toEqual([
      [1, "csv::1", "new"], [2, "csv::2", "changed"], [3, "csv::3", "unchanged"], [4, "csv::4", "error"], [5, "csv::5", "new"],
    ]);
    expect(result.rows[1].diff).toEqual([{ field: "meaning_vi", before: "nghĩa", after: "nghĩa mới" }]);
    expect(result.rows[1].currentStatus).toBe("ARCHIVED");
    expect(canCommit(result)).toBe(false);
  });

  it("does not count a missing CEFR label as a change, but does count an explicit one", () => {
    const missing = preview(line("2"), [["csv::2", existingWord("word-2")]]).preview;
    expect(missing.rows[0].kind).toBe("unchanged");
    const relabel = preview(line("2", { cefr_level: "A2" }), [["csv::2", existingWord("word-2")]]).preview;
    expect(relabel.rows[0].diff).toEqual([{ field: "cefr_level", before: "A1", after: "A2" }]);
  });

  it("maps records to the RPC rows", () => {
    const { records } = preview(line("9", { cefr_level: "A2", pronunciation_ipa: " /x/ " }));
    expect(toVocabularyRows(records)[0]).toEqual({
      source: "csv", source_ref: "9", topic_id: "t-travel", word: "word-9", meaning_vi: "nghĩa", definition_en: null, example_sentence: "Example.",
      pronunciation_ipa: "/x/", level: "BEGINNER", cefr_level: "A2", status: null, line: 1,
    });
  });
});

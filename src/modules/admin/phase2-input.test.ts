import { describe, expect, it } from "vitest";
import { AdminError } from "./errors";
import { readLearnerFilters, readLockReason } from "./learners-filters";
import { filterTopics, mapTopicRow, readCreateTopic, readTopicFilters, readUpdateTopic } from "./topics-input";
import { readVocabularyFilters, vocabularyFiltersQuery } from "./vocabulary/filters";
import { readCreateWord, readUpdateWord, readWordStatus, toWordRpcFields } from "./vocabulary/input";

const uuid = "6f2d4b9e-1c3a-4d5e-8f70-123456789abc";

function fieldsOf(run: () => unknown) {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(AdminError);
    return Object.keys(((error as AdminError).details as { fields: Record<string, string> }).fields).sort();
  }
  throw new Error("expected AdminError");
}

describe("topic input", () => {
  it("normalises a new topic and defaults it to hidden", () => {
    expect(readCreateTopic({ modeId: uuid, slug: " Daily-Routine ", name: " Daily routine ", difficulty: "beginner" }))
      .toEqual({ modeId: uuid, slug: "daily-routine", name: "Daily routine", description: null, difficulty: "BEGINNER", isActive: false });
    expect(fieldsOf(() => readCreateTopic({ modeId: "x", slug: "Bad slug", name: "A", difficulty: "EASY" }))).toEqual(["difficulty", "modeId", "name", "slug"]);
  });

  it("only reads name, description and difficulty on update", () => {
    expect(readUpdateTopic({ name: "Travel", slug: "ignored", modeId: uuid })).toEqual({ name: "Travel", description: null, difficulty: null });
  });

  it("filters topics in memory by mode, visibility and text", () => {
    const rows = [
      mapTopicRow({ id: "1", mode_code: "GENERAL", name: "Travel", slug: "travel", is_active: true }),
      mapTopicRow({ id: "2", mode_code: "GENERAL", name: "Old games", slug: "old-games", is_active: false }),
      mapTopicRow({ id: "3", mode_code: "IELTS", name: "Hometown", slug: "hometown", is_active: true }),
    ];
    expect(filterTopics(rows, readTopicFilters(new URLSearchParams("mode=general&visibility=visible"))).map((row) => row.id)).toEqual(["1"]);
    expect(filterTopics(rows, readTopicFilters(new URLSearchParams("q=GAMES"))).map((row) => row.id)).toEqual(["2"]);
    expect(() => readTopicFilters(new URLSearchParams("visibility=maybe"))).toThrow(AdminError);
  });
});

describe("vocabulary input", () => {
  const base = { topicId: uuid, word: " passport ", meaningVi: "hộ chiếu", exampleSentence: "Show it.", level: "beginner" };

  it("keeps the CEFR label inside the level", () => {
    expect(readCreateWord({ ...base, cefrLevel: "a2" })).toMatchObject({ word: "passport", level: "BEGINNER", cefrLevel: "A2", status: "DRAFT" });
    expect(fieldsOf(() => readCreateWord({ ...base, cefrLevel: "C1" }))).toEqual(["cefrLevel"]);
    expect(fieldsOf(() => readCreateWord({ topicId: "x", level: "x" }))).toEqual(["exampleSentence", "level", "meaningVi", "topicId", "word"]);
  });

  it("requires the loaded updated_at on update and never sends status", () => {
    expect(fieldsOf(() => readUpdateWord(base))).toEqual(["expectedUpdatedAt"]);
    const input = readUpdateWord({ ...base, expectedUpdatedAt: "2026-11-04T10:00:00.123456+00:00", status: "ACTIVE" });
    expect(toWordRpcFields(input)).not.toHaveProperty("status");
    expect(() => readWordStatus({ status: "DELETED" })).toThrow(AdminError);
  });

  it("reads list filters, including words without a CEFR label", () => {
    const filters = readVocabularyFilters(new URLSearchParams(`topicId=${uuid}&cefr=none&q=pass,port&page=2`));
    expect(filters).toMatchObject({ topicId: uuid, cefr: "NONE", q: "pass port", page: 2 });
    expect(vocabularyFiltersQuery(filters, 3)).toBe(`topicId=${uuid}&cefr=NONE&q=pass+port&page=3`);
    expect(() => readVocabularyFilters(new URLSearchParams("cefr=D1"))).toThrow(AdminError);
  });
});

describe("learner input", () => {
  it("accepts locked and admin filters and strips LIKE wildcards", () => {
    expect(readLearnerFilters(new URLSearchParams("status=locked&q=%25lan_"))).toMatchObject({ status: "LOCKED", q: "lan" });
    expect(() => readLearnerFilters(new URLSearchParams("status=banned"))).toThrow(AdminError);
  });

  it("requires a 3 to 500 character lock reason", () => {
    expect(readLockReason({ reason: "  Spam trong hội thoại  " })).toBe("Spam trong hội thoại");
    expect(() => readLockReason({ reason: "no" })).toThrow(AdminError);
    expect(() => readLockReason({})).toThrow(AdminError);
  });
});

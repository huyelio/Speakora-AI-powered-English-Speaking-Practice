import { describe, expect, it } from "vitest";
import type { GrammarLessonSnapshot } from "../grammar/types";
import type { CefrLevel } from "../profile/types";
import { catalogUnits } from "./catalog";
import { validateUnit } from "./catalog/validate";
import { contentHash, generateUnits, questionDifficulty, type GenerationSources, type LearnerKnowledge } from "./generate-units";

const topics = ["travel", "transportation", "shopping", "work", "technology"].map((slug, index) => ({ id: `t-${index}`, slug, name: slug }));
const questions = topics.flatMap(({ slug }) => ["BEGINNER", "INTERMEDIATE"].flatMap((difficulty) =>
  Array.from({ length: 6 }, (_, index) => ({ code: `Q_${slug.toUpperCase()}_${difficulty[0]}_${index + 1}`, topicSlug: slug, difficulty }))));
const words = topics.flatMap(({ slug }) => (["A1", "A2", "B1", "B2"] as CefrLevel[]).flatMap((cefr) =>
  Array.from({ length: 3 }, (_, index) => ({ id: `${slug}-${cefr}-${index}`, topicSlug: slug, word: `${slug} ${cefr} ${index}`, meaningVi: "nghĩa", example: null, cefr }))));
const lesson = (slug: string, cefrLevel: CefrLevel, itemId = slug): GrammarLessonSnapshot =>
  ({ itemId, slug, version: 1, title: slug, cefrLevel, explanation: "x", patterns: [], commonMistakes: [], quiz: [], speakingPrompt: null });
const sources: GenerationSources = {
  topics, questions, words,
  lessons: [
    { lesson: lesson("a1-general", "A1"), topicSlug: null },
    { lesson: lesson("a1-travel", "A1"), topicSlug: "travel" },
    { lesson: lesson("a2-travel", "A2"), topicSlug: "travel" },
    { lesson: lesson("b1-work", "B1"), topicSlug: "work" },
    { lesson: lesson("a2-other", "A2"), topicSlug: null },
  ],
};
const nobody: LearnerKnowledge = { preferredTopicIds: [], learnedGrammarItemIds: new Set(), doneActivities: new Set() };
const run = (goalCode: "TRAVEL" | "WORK" | "DAILY_COMMUNICATION", contentLevel: CefrLevel, learner = nobody, input = sources) =>
  generateUnits({ goalCode, contentLevel, sources: input, learner, authored: catalogUnits });
const activity = (unit: { activities: { type: string }[] }, type: string) => unit.activities.find((entry) => entry.type === type) as never as {
  id: string; source: { questionCodes?: string[]; slug?: string; topicSlug?: string }; preview?: { words: { en: string }[] };
};

describe("generateUnits", () => {
  it("builds one valid step per goal topic, at the chosen level, in the goal's order", () => {
    const { units, gaps } = run("TRAVEL", "A2");
    expect(units.map((unit) => unit.id)).toEqual(["GEN_A2_TRAVEL", "GEN_A2_TRANSPORTATION", "GEN_A2_SHOPPING"]);
    expect(gaps).toEqual([]);
    for (const unit of units) expect(validateUnit(unit)).toEqual([]);
    const travel = units[0];
    expect(travel).toMatchObject({ contentLevel: "A2", goalCodes: ["TRAVEL"], title: "Du lịch", prerequisites: [] });
    // A2 is the upper level of the BEGINNER band, so it takes the next three questions.
    expect(activity(travel, "SPEAKING").source).toEqual({ kind: "GENERAL_PRACTICE", topicSlug: "travel", questionCodes: ["Q_TRAVEL_B_4", "Q_TRAVEL_B_5", "Q_TRAVEL_B_6"] });
    // The level first, then one below, then one above; at most eight.
    expect(activity(travel, "VOCAB").preview!.words.map((word) => word.en)).toEqual([
      "travel A2 0", "travel A2 1", "travel A2 2", "travel A1 0", "travel A1 1", "travel A1 2", "travel B1 0", "travel B1 1",
    ]);
  });

  it("gives different steps for different goals and levels, and the same steps for the same input", () => {
    expect(run("WORK", "B1").units.map((unit) => unit.id)).toEqual(["GEN_B1_WORK", "GEN_B1_TECHNOLOGY", "GEN_B1_TRANSPORTATION"]);
    expect(activity(run("TRAVEL", "A1").units[0], "SPEAKING").source.questionCodes).toEqual(["Q_TRAVEL_B_1", "Q_TRAVEL_B_2", "Q_TRAVEL_B_3"]);
    expect(activity(run("TRAVEL", "B1").units[0], "SPEAKING").source.questionCodes?.[0]).toBe("Q_TRAVEL_I_1");
    expect(run("TRAVEL", "A2")).toEqual(run("TRAVEL", "A2"));
    expect(questionDifficulty("C1")).toBe("ADVANCED");
  });

  it("picks the closest lesson at or below the level, prefers the topic and an unlearned one, and uses each once", () => {
    const slugs = (learner = nobody) => run("TRAVEL", "A2", learner).units.map((unit) => activity(unit, "GRAMMAR_TIP").source.slug);
    expect(slugs()).toEqual(["a2-travel", "a2-other", "a1-general"]);
    expect(slugs({ ...nobody, learnedGrammarItemIds: new Set(["a2-travel"]) })).toEqual(["a2-travel", "a2-other", "a1-general"]);
    expect(slugs({ ...nobody, learnedGrammarItemIds: new Set(["a2-other"]) })[1]).toBe("a2-other");
    // B1 never takes a lesson above its level, and falls back below it when needed.
    expect(run("WORK", "B1").units.map((unit) => activity(unit, "GRAMMAR_TIP").source.slug)).toEqual(["b1-work", "a2-other", "a2-travel"]);
  });

  it("reports a topic without enough content as a gap instead of a thin step", () => {
    const thin = { ...sources, questions: questions.filter((question) => question.topicSlug !== "shopping"),
      words: words.filter((word) => word.topicSlug !== "transportation" || word.cefr === "B2") };
    const { units, gaps } = run("TRAVEL", "A2", nobody, thin);
    expect(units.map((unit) => unit.id)).toEqual(["GEN_A2_TRAVEL"]);
    expect(gaps).toEqual([
      { unitId: "GEN_A2_TRANSPORTATION", problem: "not enough vocabulary" },
      { unitId: "GEN_A2_SHOPPING", problem: "not enough speaking questions" },
    ]);
    expect(run("TRAVEL", "A2", nobody, { ...sources, lessons: [] }).gaps[0]).toEqual({ unitId: "GEN_A2_TRAVEL", problem: "no grammar lesson" });
  });

  it("puts preferred topics first and leaves out steps the learner already finished", () => {
    expect(run("TRAVEL", "A2", { ...nobody, preferredTopicIds: ["t-2"] }).units[0].id).toBe("GEN_A2_SHOPPING");
    const first = run("TRAVEL", "A2").units[0];
    const doneActivities = new Set(first.activities.filter((entry) => entry.required).map((entry) => `${entry.id}:${entry.version}`));
    const result = run("TRAVEL", "A2", { ...nobody, doneActivities });
    expect(result.skippedKnown).toEqual(["GEN_A2_TRAVEL"]);
    expect(result.units.map((unit) => unit.id)).not.toContain("GEN_A2_TRAVEL");
  });

  it("leaves the written A1 steps' topics to them", () => {
    const written = new Set(catalogUnits.flatMap((unit) => unit.activities.flatMap((entry) => entry.type === "SPEAKING" ? [entry.source.topicSlug] : [])));
    const generated = run("DAILY_COMMUNICATION", "A1", nobody, { ...sources, topics: [...topics, { id: "t-x", slug: "daily-routine", name: "x" }] }).units;
    expect(generated.map((unit) => activity(unit, "SPEAKING").source.topicSlug).some((slug) => written.has(slug!))).toBe(false);
  });

  it("changes an activity id when its content changes, so old completions do not count", () => {
    expect(contentHash(["a", "b"])).toBe(contentHash(["a", "b"]));
    expect(contentHash(["a", "b"])).not.toBe(contentHash(["a", "c"]));
    expect(contentHash(["x"])).toMatch(/^[A-Z0-9]{6}$/);
  });
});

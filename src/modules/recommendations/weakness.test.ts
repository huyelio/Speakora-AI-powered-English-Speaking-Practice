import { describe, expect, it } from "vitest";
import { recurringWeakWords, topicWeaknessTags, weakSkills, weaknessProfile, type SkillObservation, type WeaknessSkill, type WeaknessSourceKind } from "./weakness";

function observation(
  id: string, day: number, weak: boolean,
  { skill = "GRAMMAR", kind = "SPEAKING_ASSESSMENT", words = [] }: { skill?: WeaknessSkill; kind?: WeaknessSourceKind; words?: string[] } = {},
): SkillObservation {
  return {
    source: { kind, id, observedAt: `2026-11-${String(day).padStart(2, "0")}T10:00:00.000Z` },
    skill, weak, legacy: false,
    evidence: words.length
      ? words.map((word) => ({ kind: "WEAK_WORD" as const, word, vocabularyItemId: null, reason: "WORD_ACCURACY" as const }))
      : weak ? [{ kind: "LEVEL_GAP" as const, criterion: "grammatical_range_accuracy" as const, level: "A1" as const, referenceLevel: "A2" as const }] : [],
  };
}

describe("weaknessProfile", () => {
  it("marks a skill weak at 2 of 5 and not at 1 of 5", () => {
    const two = weaknessProfile([observation("s1", 5, true), observation("s2", 4, false), observation("s3", 3, true), observation("s4", 2, false), observation("s5", 1, false)]);
    expect(two.GRAMMAR).toMatchObject({ weak: true, hits: 2 });
    expect(two.GRAMMAR.weakSources.map((source) => source.id)).toEqual(["s1", "s3"]);
    expect(two.GRAMMAR.considered.map((source) => source.id)).toEqual(["s1", "s2", "s3", "s4", "s5"]);
    expect(two.GRAMMAR.evidence[0]).toMatchObject({ source: { id: "s1" }, evidence: { kind: "LEVEL_GAP" } });

    const one = weaknessProfile([observation("s1", 5, true), observation("s2", 4, false), observation("s3", 3, false)]);
    expect(one.GRAMMAR).toMatchObject({ weak: false, hits: 1 });
  });

  it("only looks at the 5 newest observations of a skill", () => {
    const profile = weaknessProfile([
      observation("old", 1, true),
      observation("s1", 10, true), observation("s2", 9, false), observation("s3", 8, false), observation("s4", 7, false), observation("s5", 6, false),
    ]);
    expect(profile.GRAMMAR).toMatchObject({ weak: false, hits: 1 });
    expect(profile.GRAMMAR.considered.map((source) => source.id)).not.toContain("old");
  });

  it("needs two observations before anything is weak", () => {
    expect(weaknessProfile([observation("s1", 1, true)]).GRAMMAR.weak).toBe(false);
    expect(weaknessProfile([observation("s1", 2, true), observation("s2", 1, true)]).GRAMMAR.weak).toBe(true);
  });

  it("orders ties on time by source id so the window is stable", () => {
    const observations = ["a", "b", "c", "d", "e", "f"].map((id) => observation(id, 1, id === "a"));
    expect(weaknessProfile(observations).GRAMMAR.considered.map((source) => source.id)).toEqual(["f", "e", "d", "c", "b"]);
    expect(weaknessProfile([...observations].reverse()).GRAMMAR.considered.map((source) => source.id)).toEqual(["f", "e", "d", "c", "b"]);
  });

  it("keeps one window per skill, so sources without pronunciation data do not dilute it", () => {
    const profile = weaknessProfile([
      observation("s1", 9, false), observation("s2", 8, false), observation("s3", 7, false), observation("s4", 6, false), observation("s5", 5, false),
      observation("p1", 2, true, { skill: "PRONUNCIATION", kind: "SPEAKING_PRONUNCIATION", words: ["three", "think"] }),
      observation("w1", 1, true, { skill: "PRONUNCIATION", kind: "WORD_PRONUNCIATION", words: ["three", "bread"] }),
    ]);
    expect(profile.GRAMMAR.weak).toBe(false);
    expect(profile.PRONUNCIATION).toMatchObject({ weak: true, hits: 2 });
    expect(profile.PRONUNCIATION.weakSources.map((source) => source.kind)).toEqual(["SPEAKING_PRONUNCIATION", "WORD_PRONUNCIATION"]);
    expect([...weakSkills(profile)]).toEqual(["PRONUNCIATION"]);
  });
});

describe("recurringWeakWords", () => {
  it("puts words seen in more sources first, merges case and keeps vocabulary ids", () => {
    const speaking = observation("p1", 3, true, { skill: "PRONUNCIATION", kind: "SPEAKING_PRONUNCIATION", words: ["Three", "think"] });
    const word = observation("w1", 2, true, { skill: "PRONUNCIATION", kind: "WORD_PRONUNCIATION" });
    word.evidence = [
      { kind: "WEAK_WORD", word: "three", vocabularyItemId: "v-three", reason: "OVERALL_ACCURACY" },
      { kind: "WEAK_WORD", word: "bread", vocabularyItemId: "v-bread", reason: "SYLLABLE" },
    ];
    const words = recurringWeakWords(weaknessProfile([speaking, word]));
    expect(words[0]).toMatchObject({ word: "three", vocabularyItemId: "v-three", count: 2 });
    expect(words[0].sources.map((source) => source.id)).toEqual(["p1", "w1"]);
    expect(words.slice(1).map((entry) => entry.word)).toEqual(["think", "bread"]);
  });

  it("is empty without weak pronunciation observations and respects the limit", () => {
    expect(recurringWeakWords(weaknessProfile([]))).toEqual([]);
    const many = ["a", "b", "c", "d", "e", "f", "g"];
    const profile = weaknessProfile([
      observation("p1", 2, true, { skill: "PRONUNCIATION", kind: "SPEAKING_PRONUNCIATION", words: many }),
      observation("p2", 1, true, { skill: "PRONUNCIATION", kind: "SPEAKING_PRONUNCIATION", words: ["a"] }),
    ]);
    expect(recurringWeakWords(profile, 3).map((entry) => entry.word)).toEqual(["a", "b", "c"]);
  });
});

describe("topicWeaknessTags", () => {
  it("keeps the weak speaking skills for topic ranking and leaves pronunciation out", () => {
    const profile = weaknessProfile([
      observation("s1", 2, true), observation("s2", 1, true),
      observation("p1", 2, true, { skill: "PRONUNCIATION", kind: "SPEAKING_PRONUNCIATION", words: ["a", "b"] }),
      observation("p2", 1, true, { skill: "PRONUNCIATION", kind: "SPEAKING_PRONUNCIATION", words: ["a", "c"] }),
    ]);
    expect([...weakSkills(profile)].sort()).toEqual(["GRAMMAR", "PRONUNCIATION"]);
    expect(topicWeaknessTags(profile)).toEqual(["GRAMMAR"]);
  });
});

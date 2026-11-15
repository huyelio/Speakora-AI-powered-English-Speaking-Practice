import { describe, expect, it } from "vitest";
import { catalogUnits } from "./catalog";
import { buildQuestion, buildRound, isCorrect, vocabPracticePassed, type PracticeWord } from "./vocab-practice";

const words = catalogUnits[0].activities.find((activity) => activity.type === "VOCAB")!.preview.words as PracticeWord[];

/** Deterministic random for stable shuffles. */
function seeded(seed = 7) {
  let state = seed;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

describe("vocabulary practice questions", () => {
  it("asks every word once, alternating listening with meaning when audio is available", () => {
    const round = buildRound(words, true, seeded());
    expect(round.map((question) => question.word.en).sort()).toEqual(words.map((word) => word.en).sort());
    expect(round.map((question) => question.kind)).toEqual(round.map((_, index) => (index % 2 ? "LISTEN" : "MEANING")));
    expect(buildRound(words, false, seeded()).every((question) => question.kind === "MEANING")).toBe(true);
  });

  it("offers the word plus three different words of the same step", () => {
    for (const word of words) {
      const question = buildQuestion(word, words, "MEANING", seeded(3));
      expect(question.options).toHaveLength(4);
      expect(new Set(question.options).size).toBe(4);
      expect(question.options).toContain(word.en);
      expect(question.options.every((option) => words.some((entry) => entry.en === option))).toBe(true);
      expect(isCorrect(question, ` ${word.en.toUpperCase()} `)).toBe(true);
    }
  });

  it("uses fewer options when the step has fewer words", () => {
    expect(buildQuestion(words[0], words.slice(0, 2), "MEANING").options).toHaveLength(2);
  });
});

describe("vocabPracticePassed", () => {
  const all = Object.fromEntries(words.map((word) => [word.en, word.en]));

  it("accepts an answer sheet with every word right", () => {
    expect(vocabPracticePassed(words, all)).toBe(true);
    expect(vocabPracticePassed(words, Object.fromEntries(words.map((word) => [word.en.toUpperCase(), ` ${word.en} `])))).toBe(true);
  });

  it("refuses a missing, partial, wrong or padded sheet", () => {
    expect(vocabPracticePassed(words, undefined)).toBe(false);
    expect(vocabPracticePassed(words, {})).toBe(false);
    expect(vocabPracticePassed(words, Object.fromEntries(Object.entries(all).slice(1)))).toBe(false);
    expect(vocabPracticePassed(words, { ...all, [words[0].en]: words[1].en })).toBe(false);
    expect(vocabPracticePassed(words, { ...Object.fromEntries(Object.entries(all).slice(1)), extra: "extra" })).toBe(false);
    expect(vocabPracticePassed([], {})).toBe(false);
  });
});

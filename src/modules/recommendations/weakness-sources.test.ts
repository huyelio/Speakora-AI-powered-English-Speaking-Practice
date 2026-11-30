import { describe, expect, it } from "vitest";
import type { PronunciationAnalysisResult } from "../pronunciation-analysis/types";
import { observeAssessment, observeSpeakingPronunciation, observeWordPronunciation } from "./weakness-sources";

type Criterion = { summary: string; example: { original: string; corrected: string | null } | null; level?: string };

function general(criteria: { fluency_coherence?: Criterion; lexical_resource?: Criterion; grammatical_range_accuracy?: Criterion } = {}) {
  const fine = (level?: string): Criterion => ({ summary: "Ổn.", example: null, ...(level ? { level } : {}) });
  return {
    overall_feedback: "Bạn truyền đạt ý rõ ràng.",
    criteria: {
      fluency_coherence: criteria.fluency_coherence ?? fine("A2"),
      lexical_resource: criteria.lexical_resource ?? fine("A2"),
      grammatical_range_accuracy: criteria.grammatical_range_accuracy ?? fine("A2"),
    },
    strengths: [], improvements: [], next_steps: [],
    useful_phrase: "From my point of view, ...",
    recommendation_tags: ["GRAMMAR", "VOCABULARY", "TRAVEL"],
  };
}

const observe = (rawOutput: unknown, referenceLevel: "A1" | "A2" | "B1" = "A2") =>
  observeAssessment({ sessionId: "s1", assessedAt: "2026-11-20T10:00:00.000Z", rawOutput, referenceLevel });
const weakOf = (observations: ReturnType<typeof observe>) => observations.filter((entry) => entry.weak).map((entry) => entry.skill);

describe("observeAssessment", () => {
  it("records every criterion, weak or not, and never reads recommendation_tags", () => {
    const observations = observe(general());
    expect(observations.map((entry) => entry.skill).sort()).toEqual(["COHERENCE", "FLUENCY", "GRAMMAR", "VOCABULARY"]);
    expect(weakOf(observations)).toEqual([]);
    expect(observations[0]).toMatchObject({ source: { kind: "SPEAKING_ASSESSMENT", id: "s1" }, legacy: false });
  });

  it("finds a level below the reference level, but not a level equal to it", () => {
    const below = observe(general({ lexical_resource: { summary: "Hẹp.", example: null, level: "A1" } }));
    expect(weakOf(below)).toEqual(["VOCABULARY"]);
    expect(below.find((entry) => entry.skill === "VOCABULARY")!.evidence).toEqual([
      { kind: "LEVEL_GAP", criterion: "lexical_resource", level: "A1", referenceLevel: "A2" },
    ]);
    expect(weakOf(observe(general({ lexical_resource: { summary: "Ổn.", example: null, level: "A2" } })))).toEqual([]);
  });

  it("counts a real correction at or below the reference level, not above it", () => {
    const corrected = { summary: "Sai thì.", example: { original: "She go to work", corrected: "She goes to work" }, level: "A2" };
    const weak = observe(general({ grammatical_range_accuracy: corrected }));
    expect(weakOf(weak)).toEqual(["GRAMMAR"]);
    expect(weak.find((entry) => entry.skill === "GRAMMAR")!.evidence).toEqual([
      { kind: "CORRECTION", criterion: "grammatical_range_accuracy", level: "A2", original: "She go to work", corrected: "She goes to work" },
    ]);
    expect(weakOf(observe(general({ grammatical_range_accuracy: { ...corrected, level: "B1" } })))).toEqual([]);
  });

  it("ignores corrections that only change case or punctuation, and examples without a correction", () => {
    const same = { summary: "Ổn.", example: { original: "i like it", corrected: "I like it." }, level: "A2" };
    const none = { summary: "Ổn.", example: { original: "I like it", corrected: null }, level: "A2" };
    expect(weakOf(observe(general({ grammatical_range_accuracy: same, lexical_resource: none })))).toEqual([]);
  });

  it("derives both fluency and coherence from their shared criterion", () => {
    const observations = observe(general({ fluency_coherence: { summary: "Rời rạc.", example: null, level: "A1" } }));
    expect(weakOf(observations).sort()).toEqual(["COHERENCE", "FLUENCY"]);
  });

  it("can only use corrections at A1, since nothing is below A1", () => {
    expect(weakOf(observe(general({ lexical_resource: { summary: "Hẹp.", example: null, level: "A1" } }), "A1"))).toEqual([]);
    const corrected = { summary: "Sai.", example: { original: "I has a cat", corrected: "I have a cat" }, level: "A1" };
    expect(weakOf(observe(general({ grammatical_range_accuracy: corrected }), "A1"))).toEqual(["GRAMMAR"]);
  });

  it("reads results saved before per-criterion levels through their corrections only", () => {
    const legacy = observe(general({
      fluency_coherence: { summary: "Ổn.", example: null },
      lexical_resource: { summary: "Ổn.", example: null },
      grammatical_range_accuracy: { summary: "Sai.", example: { original: "He go", corrected: "He goes" } },
    }));
    expect(legacy.every((entry) => entry.legacy)).toBe(true);
    expect(weakOf(legacy)).toEqual(["GRAMMAR"]);
  });

  it("gives nothing for broken output or a Quick Check result", () => {
    expect(observe(null)).toEqual([]);
    expect(observe({ ...general(), criteria: undefined })).toEqual([]);
    expect(observe({ estimated_cefr: "A2", feedback: "Tốt", recommendation: "Luyện thêm" })).toEqual([]);
  });
});

type Syllable = { accuracy: number; isMissing: boolean; isExtra: boolean };
const spoken = (text: string, accuracy: number, syllables: Partial<Syllable>[] = [{}]) => ({
  text, accuracy, syllables: syllables.map((part) => ({ accuracy: 90, isMissing: false, isExtra: false, ...part })),
});
const metadata = (words: ReturnType<typeof spoken>[], schemaVersion: 1 | 2 = 1) => ({
  pronunciation: { provider: "azure", result: { schemaVersion, languageCode: "en", overall: { accuracy: 85 }, words } },
});
const observeSpoken = (items: unknown[]) => observeSpeakingPronunciation({ sessionId: "s1", observedAt: "2026-11-20T10:00:00.000Z", metadata: items });

describe("observeSpeakingPronunciation", () => {
  it("gives nothing without analysed answers", () => {
    expect(observeSpoken([])).toEqual([]);
    expect(observeSpoken([{}, { pronunciation: { provider: "other", result: {} } }])).toEqual([]);
  });

  it("is weak from two different words below 70, counting a repeated word once", () => {
    expect(observeSpoken([metadata([spoken("three", 60), spoken("Three", 50)])])[0]).toMatchObject({ weak: false });
    const weak = observeSpoken([metadata([spoken("three", 60)]), metadata([spoken("think", 65, [{}]), spoken("fine", 95)], 2)]);
    expect(weak[0]).toMatchObject({ skill: "PRONUNCIATION", weak: true, source: { kind: "SPEAKING_PRONUNCIATION", id: "s1" } });
    expect(weak[0].evidence.map((entry) => entry.kind === "WEAK_WORD" && entry.word)).toEqual(["three", "think"]);
  });

  it("uses the result page rule: 75 is fine, a weak, missing or extra syllable is not", () => {
    const [observation] = observeSpoken([metadata([
      spoken("ok", 75), spoken("low", 90, [{ accuracy: 60 }]), spoken("gap", 90, [{ isMissing: true }]), spoken("more", 90, [{ isExtra: true }]),
    ])]);
    expect(observation.evidence).toEqual([
      { kind: "WEAK_WORD", word: "low", vocabularyItemId: null, reason: "SYLLABLE" },
      { kind: "WEAK_WORD", word: "gap", vocabularyItemId: null, reason: "MISSING_SOUND" },
      { kind: "WEAK_WORD", word: "more", vocabularyItemId: null, reason: "EXTRA_SOUND" },
    ]);
  });

  it("records a clean analysis as not weak, so it takes its place in the window", () => {
    expect(observeSpoken([metadata([spoken("fine", 95)])])).toEqual([
      expect.objectContaining({ skill: "PRONUNCIATION", weak: false, evidence: [] }),
    ]);
  });
});

function wordResult(accuracy: number, syllable: Partial<Syllable> = {}): PronunciationAnalysisResult {
  return {
    schemaVersion: 1, referenceText: "word", scoredText: "word", languageCode: "en",
    overall: { speakingRate: null, accuracy, completeness: 100 },
    words: [{
      text: "word", accuracy, completeness: 100, startMs: 0, endMs: 500, charStart: 0, charEnd: 4,
      syllables: [{
        text: "word", expectedIpa: null, detectedIpa: null, accuracy: 90, completeness: null, pitch: "UNKNOWN",
        durationMs: null, startMs: null, endMs: null, isMissing: false, isExtra: false, ...syllable,
      }],
    }],
  } as PronunciationAnalysisResult;
}

describe("observeWordPronunciation", () => {
  const observeItems = (items: Parameters<typeof observeWordPronunciation>[0]["items"]) =>
    observeWordPronunciation({ sessionId: "p1", observedAt: "2026-11-20T10:00:00.000Z", items });

  it("gives nothing when no item was analysed", () => {
    expect(observeItems([{ vocabularyItemId: "v1", word: "bread", result: null }])).toEqual([]);
  });

  it("uses isWeakPronunciationResult and keeps vocabulary ids", () => {
    const [observation] = observeItems([
      { vocabularyItemId: "v1", word: "bread", result: wordResult(79) },
      { vocabularyItemId: "v2", word: "three", result: wordResult(95, { accuracy: 60 }) },
      { vocabularyItemId: "v3", word: "fine", result: wordResult(95) },
      { vocabularyItemId: "v4", word: "skip", result: null },
    ]);
    expect(observation).toMatchObject({ skill: "PRONUNCIATION", weak: true, source: { kind: "WORD_PRONUNCIATION", id: "p1" } });
    expect(observation.evidence).toEqual([
      { kind: "WEAK_WORD", word: "bread", vocabularyItemId: "v1", reason: "OVERALL_ACCURACY" },
      { kind: "WEAK_WORD", word: "three", vocabularyItemId: "v2", reason: "SYLLABLE" },
    ]);
  });

  it("is not weak with a single weak item", () => {
    expect(observeItems([{ vocabularyItemId: "v1", word: "bread", result: wordResult(60) }, { vocabularyItemId: "v2", word: "fine", result: wordResult(95) }])[0].weak).toBe(false);
  });
});

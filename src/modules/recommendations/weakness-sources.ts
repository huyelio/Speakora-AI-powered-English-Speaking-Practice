import { parseGeneralAssessmentOutput } from "../assessment/general-schema";
import type { CriterionFeedback } from "../assessment/schema";
import { readPronunciationResults, speakingWordNeedsPractice, type StoredWord } from "../practice/pronunciation-feedback";
import { cefrLevels, type CefrLevel } from "../profile/types";
import type { PronunciationAnalysisResult } from "../pronunciation-analysis/types";
import { isWeakPronunciationResult } from "../pronunciation-practice/scoring";
import { normalizeWord, type SkillObservation, type WeaknessCriterion, type WeaknessEvidence, type WeaknessSkill, type WeakWordReason } from "./weakness";

/**
 * Adapters from stored results to weakness observations. Each returns [] when the source has no usable data, so
 * missing data is never read as a weakness (report §2.1).
 */

const criterionSkills: Readonly<Record<WeaknessCriterion, readonly WeaknessSkill[]>> = {
  lexical_resource: ["VOCABULARY"],
  grammatical_range_accuracy: ["GRAMMAR"],
  // Fluency and coherence share one criterion, so the code cannot tell them apart.
  fluency_coherence: ["FLUENCY", "COHERENCE"],
};

/** A pronunciation observation is weak when at least this many different words need practice. */
export const MIN_WEAK_WORDS = 2;

const levelIndex = (level: CefrLevel) => cefrLevels.indexOf(level);
/** Lower case, no punctuation, single spaces: speech recognition adds punctuation and capitals. */
const normalizeSentence = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, " ").replace(/\s+/g, " ").trim();

function criterionEvidence(criterion: WeaknessCriterion, feedback: CriterionFeedback, referenceLevel: CefrLevel): WeaknessEvidence[] {
  const level = feedback.level ?? null;
  const evidence: WeaknessEvidence[] = [];
  if (level && levelIndex(level) < levelIndex(referenceLevel)) evidence.push({ kind: "LEVEL_GAP", criterion, level, referenceLevel });
  const example = feedback.example;
  // A correction above the content level is a stronger alternative, not a weakness.
  const correctionCounts = !level || levelIndex(level) <= levelIndex(referenceLevel);
  if (correctionCounts && example?.corrected && normalizeSentence(example.corrected) !== normalizeSentence(example.original)) {
    evidence.push({ kind: "CORRECTION", criterion, level, original: example.original, corrected: example.corrected });
  }
  return evidence;
}

/**
 * A graded General session: each criterion is weak when its CEFR level is below the reference level, or when its
 * example carries a real correction (the original was checked against the transcript when it was graded). Results
 * from before per-criterion levels can only show corrections. `recommendation_tags` are not read.
 */
export function observeAssessment(input: { sessionId: string; assessedAt: string; rawOutput: unknown; referenceLevel: CefrLevel }): SkillObservation[] {
  let output: ReturnType<typeof parseGeneralAssessmentOutput>;
  try {
    output = parseGeneralAssessmentOutput(input.rawOutput);
  } catch {
    return [];
  }
  const source = { kind: "SPEAKING_ASSESSMENT" as const, id: input.sessionId, observedAt: input.assessedAt };
  const criteria = Object.entries(output.criteria) as [WeaknessCriterion, CriterionFeedback][];
  const legacy = criteria.every(([, feedback]) => feedback.level === undefined);
  return criteria.flatMap(([criterion, feedback]) => {
    const evidence = criterionEvidence(criterion, feedback, input.referenceLevel);
    return criterionSkills[criterion].map((skill) => ({ source, skill, weak: evidence.length > 0, legacy, evidence }));
  });
}

function spokenWordReason(word: StoredWord): WeakWordReason {
  if (word.syllables.some((part) => part.isMissing)) return "MISSING_SOUND";
  if (word.syllables.some((part) => part.isExtra)) return "EXTRA_SOUND";
  if (word.syllables.some((part) => part.accuracy < 70)) return "SYLLABLE";
  return "WORD_ACCURACY";
}

function observeWords(source: SkillObservation["source"], words: readonly WeaknessEvidence[]): SkillObservation[] {
  return [{ source, skill: "PRONUNCIATION", weak: words.length >= MIN_WEAK_WORDS, legacy: false, evidence: [...words] }];
}

/**
 * The pronunciation of a General session's answers (transcript `provider_metadata`): words needing practice by the
 * same rule as the result page, one entry per word. No analysed answer gives no observation.
 */
export function observeSpeakingPronunciation(input: { sessionId: string; observedAt: string; metadata: readonly unknown[] }): SkillObservation[] {
  const results = readPronunciationResults(input.metadata);
  if (!results.length) return [];
  const seen = new Set<string>();
  const words: WeaknessEvidence[] = [];
  for (const word of results.flatMap((result) => result.words)) {
    const key = normalizeWord(word.text);
    if (!speakingWordNeedsPractice(word) || seen.has(key)) continue;
    seen.add(key);
    words.push({ kind: "WEAK_WORD", word: word.text.trim(), vocabularyItemId: null, reason: spokenWordReason(word) });
  }
  return observeWords({ kind: "SPEAKING_PRONUNCIATION", id: input.sessionId, observedAt: input.observedAt }, words);
}

function wordPracticeReason(result: PronunciationAnalysisResult): WeakWordReason {
  if (result.overall.accuracy < 80) return "OVERALL_ACCURACY";
  const syllables = result.words.flatMap((word) => word.syllables);
  if (syllables.some((part) => part.isMissing)) return "MISSING_SOUND";
  if (syllables.some((part) => part.isExtra)) return "EXTRA_SOUND";
  return "SYLLABLE";
}

/**
 * A word pronunciation session: each item with its latest successful result, weak by `isWeakPronunciationResult`
 * (overall below 80, or a syllable below 70, missing or extra). Items never analysed are skipped.
 */
export function observeWordPronunciation(input: {
  sessionId: string;
  observedAt: string;
  items: readonly { vocabularyItemId: string; word: string; result: PronunciationAnalysisResult | null }[];
}): SkillObservation[] {
  const analysed = input.items.filter((item): item is typeof item & { result: PronunciationAnalysisResult } => item.result !== null);
  if (!analysed.length) return [];
  const words: WeaknessEvidence[] = analysed
    .filter((item) => isWeakPronunciationResult(item.result))
    .map((item) => ({ kind: "WEAK_WORD", word: item.word, vocabularyItemId: item.vocabularyItemId, reason: wordPracticeReason(item.result) }));
  return observeWords({ kind: "WORD_PRONUNCIATION", id: input.sessionId, observedAt: input.observedAt }, words);
}

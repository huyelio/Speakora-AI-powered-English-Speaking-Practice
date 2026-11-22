import { msg } from "../../i18n/translate";
import type { GrammarLessonSnapshot } from "../grammar/types";
import { cefrLevels, type CefrLevel } from "../profile/types";
import type { CatalogActivity, CatalogUnit, ReviewSkillTag, RoadmapGoalCode } from "./catalog/types";
import { goalTopics, topicTitles } from "./goal-topics";
import type { ContentGap } from "./select-units";

/** Bank rows the generator reads; loaded by the repository, so this module stays pure and testable. */
export type GenerationTopic = { id: string; slug: string; name: string };
export type GenerationQuestion = { code: string; topicSlug: string; difficulty: string };
export type GenerationWord = { id: string; topicSlug: string; word: string; meaningVi: string; example: string | null; cefr: CefrLevel | null };
export type GenerationLesson = { lesson: GrammarLessonSnapshot; topicSlug: string | null };
export type GenerationSources = {
  topics: readonly GenerationTopic[];
  questions: readonly GenerationQuestion[];
  words: readonly GenerationWord[];
  lessons: readonly GenerationLesson[];
};
/** What the learner already has: preferred topics (ids), learned library lessons and done roadmap activities. */
export type LearnerKnowledge = {
  preferredTopicIds: readonly string[];
  learnedGrammarItemIds: ReadonlySet<string>;
  /** `${activityId}:${version}` of every roadmap completion. */
  doneActivities: ReadonlySet<string>;
};

export type GenerationResult = { units: CatalogUnit[]; gaps: ContentGap[]; skippedKnown: string[] };

export const QUESTIONS_PER_STEP = 3;
export const MIN_WORDS = 4;
export const MAX_WORDS = 8;
/** Generated steps come after the written ones, which use order indexes from 1. */
const GENERATED_ORDER_START = 100;

const titles = {
  vocab: msg("Từ vựng cần dùng"),
  grammar: msg("Ngữ pháp"),
  pronunciation: msg("Phát âm từ trọng tâm"),
  speaking: msg("Luyện nói theo bài"),
};
const objectives = {
  basic: msg("Dùng từ và mẫu câu quen thuộc để nói ngắn gọn về chủ đề này."),
  independent: msg("Trao đổi, giải thích và nêu ý kiến về chủ đề này."),
};

/** The question difficulty a CEFR level uses; BEGINNER questions serve A1 and A2, and so on. */
export function questionDifficulty(level: CefrLevel): string {
  return level === "A1" || level === "A2" ? "BEGINNER" : level === "B1" || level === "B2" ? "INTERMEDIATE" : "ADVANCED";
}

/** Short stable hash (FNV-1a), so changed content gives a new activity id and old completions do not carry over. */
export function contentHash(parts: readonly string[]): string {
  let hash = 0x811c9dc5;
  for (const char of parts.join("|")) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36).toUpperCase().padStart(6, "0").slice(-6);
}

const levelIndex = (level: CefrLevel) => cefrLevels.indexOf(level);
const normalize = (word: string) => word.trim().toLowerCase();

/** Three questions of the topic at the level's difficulty. The upper level of a band takes the next three, so A1 and A2 differ. */
function pickQuestions(questions: readonly GenerationQuestion[], topicSlug: string, level: CefrLevel): string[] | null {
  const codes = questions.filter((question) => question.topicSlug === topicSlug && question.difficulty === questionDifficulty(level))
    .map((question) => question.code).sort();
  if (codes.length < QUESTIONS_PER_STEP) return null;
  const upperOfBand = levelIndex(level) % 2 === 1;
  const start = upperOfBand && codes.length >= QUESTIONS_PER_STEP * 2 ? QUESTIONS_PER_STEP : 0;
  return codes.slice(start, start + QUESTIONS_PER_STEP);
}

/** 4–8 distinct words of the topic: the level first, then one level below, then one above. */
function pickWords(words: readonly GenerationWord[], topicSlug: string, level: CefrLevel): GenerationWord[] | null {
  const index = levelIndex(level);
  const bands = [index, index - 1, index + 1].filter((entry) => entry >= 0 && entry < cefrLevels.length).map((entry) => cefrLevels[entry]);
  const seen = new Set<string>();
  const chosen: GenerationWord[] = [];
  for (const band of bands) {
    const inBand = words.filter((word) => word.topicSlug === topicSlug && word.cefr === band && word.meaningVi.trim())
      .sort((left, right) => left.word.localeCompare(right.word) || left.id.localeCompare(right.id));
    for (const word of inBand) {
      if (chosen.length >= MAX_WORDS || seen.has(normalize(word.word))) continue;
      seen.add(normalize(word.word));
      chosen.push(word);
    }
  }
  return chosen.length >= MIN_WORDS ? chosen : null;
}

/**
 * The library lesson for a step: at or below the level, the closest level first, then the step's topic, then one the
 * learner has not learned. A lesson is used once per roadmap.
 */
function pickLesson(lessons: readonly GenerationLesson[], topicSlug: string, level: CefrLevel, used: ReadonlySet<string>, learned: ReadonlySet<string>) {
  const index = levelIndex(level);
  return lessons
    .filter(({ lesson }) => !used.has(lesson.slug) && levelIndex(lesson.cefrLevel) <= index)
    .sort((left, right) =>
      (index - levelIndex(left.lesson.cefrLevel)) - (index - levelIndex(right.lesson.cefrLevel))
      || Number(right.topicSlug === topicSlug) - Number(left.topicSlug === topicSlug)
      || Number(learned.has(left.lesson.itemId)) - Number(learned.has(right.lesson.itemId))
      || left.lesson.slug.localeCompare(right.lesson.slug))[0] ?? null;
}

/** The goal's topics with the learner's preferred ones first, keeping the goal order otherwise. */
function orderedTopics(goalCode: RoadmapGoalCode, topics: readonly GenerationTopic[], preferredTopicIds: readonly string[]): GenerationTopic[] {
  const bySlug = new Map(topics.map((topic) => [topic.slug, topic]));
  const inGoal = goalTopics[goalCode].flatMap((slug) => bySlug.get(slug) ?? []);
  const preferred = new Set(preferredTopicIds);
  return [...inGoal.filter((topic) => preferred.has(topic.id)), ...inGoal.filter((topic) => !preferred.has(topic.id))];
}

/**
 * Builds roadmap steps from the content banks for one goal and level (report §1.4, §2.4): one step per topic of the
 * goal, with words, a grammar lesson and a speaking set at that level. Topics already covered by a written step are
 * left to it. A topic without enough content is a gap, and a step whose required work is all done is left out.
 * The same input always gives the same steps.
 */
export function generateUnits(input: {
  goalCode: RoadmapGoalCode;
  contentLevel: CefrLevel;
  sources: GenerationSources;
  learner: LearnerKnowledge;
  authored: readonly CatalogUnit[];
}): GenerationResult {
  const { goalCode, contentLevel: level, sources, learner } = input;
  const authored = input.authored.filter((unit) => unit.status === "PUBLISHED" && unit.contentLevel === level
    && (unit.goalCodes.includes(goalCode) || unit.goalCodes.includes("CORE")));
  const coveredTopics = new Set(authored.flatMap((unit) => unit.activities.flatMap((activity) => activity.type === "SPEAKING" ? [activity.source.topicSlug] : [])));
  const usedLessons = new Set(authored.flatMap((unit) => unit.activities.flatMap((activity) =>
    activity.type === "GRAMMAR_TIP" && activity.source.kind === "GRAMMAR_ITEM" ? [activity.source.slug] : [])));

  const units: CatalogUnit[] = [];
  const gaps: ContentGap[] = [];
  const skippedKnown: string[] = [];
  for (const topic of orderedTopics(goalCode, sources.topics, learner.preferredTopicIds)) {
    if (coveredTopics.has(topic.slug)) continue;
    const unitId = `GEN_${level}_${topic.slug.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`;
    const codes = pickQuestions(sources.questions, topic.slug, level);
    const words = pickWords(sources.words, topic.slug, level);
    const lesson = pickLesson(sources.lessons, topic.slug, level, usedLessons, learner.learnedGrammarItemIds);
    if (!codes) { gaps.push({ unitId, problem: "not enough speaking questions" }); continue; }
    if (!words) { gaps.push({ unitId, problem: "not enough vocabulary" }); continue; }
    if (!lesson) { gaps.push({ unitId, problem: "no grammar lesson" }); continue; }

    const id = (suffix: string, parts: readonly string[]) => `${unitId}_${suffix}_${contentHash(parts)}`;
    const vocabId = id("VOCAB", words.map((word) => word.id));
    const grammarId = id("GRAMMAR", [lesson.lesson.slug]);
    const speakingId = id("SPEAKING", codes);
    const activities: CatalogActivity[] = [
      { id: vocabId, version: 1, type: "VOCAB", required: true, title: titles.vocab, orderIndex: 1, estimatedMinutes: 3,
        preview: { words: words.map((word) => ({ en: word.word, vi: word.meaningVi, example: word.example ?? "" })) },
        source: { kind: "INLINE", vocabularyTopicSlug: topic.slug } },
      { id: grammarId, version: 1, type: "GRAMMAR_TIP", required: true, title: titles.grammar, orderIndex: 2, estimatedMinutes: 4,
        source: { kind: "GRAMMAR_ITEM", slug: lesson.lesson.slug } },
      { id: id("PRONUNCIATION", words.map((word) => word.id)), version: 1, type: "PRONUNCIATION", required: false, title: titles.pronunciation,
        orderIndex: 3, estimatedMinutes: 3, preview: { words: words.slice(0, 5).map((word) => word.word) },
        source: { kind: "VOCAB_TOPIC_LINK", topicSlug: topic.slug } },
      { id: speakingId, version: 1, type: "SPEAKING", required: true, title: titles.speaking, orderIndex: 4, estimatedMinutes: 7,
        source: { kind: "GENERAL_PRACTICE", topicSlug: topic.slug, questionCodes: codes } },
    ];
    if (activities.filter((activity) => activity.required).every((activity) => learner.doneActivities.has(`${activity.id}:${activity.version}`))) {
      skippedKnown.push(unitId);
      continue;
    }
    usedLessons.add(lesson.lesson.slug);
    const reviewMap: Partial<Record<ReviewSkillTag, string>> = { VOCABULARY: vocabId, GRAMMAR: grammarId, FLUENCY: speakingId, COHERENCE: speakingId };
    units.push({
      id: unitId, version: 1, status: "PUBLISHED", goalCodes: [goalCode], contentLevel: level,
      title: topicTitles[topic.slug] ?? topic.name,
      objective: levelIndex(level) <= levelIndex("A2") ? objectives.basic : objectives.independent,
      orderIndex: GENERATED_ORDER_START + units.length, prerequisites: [], activities, reviewMap,
    });
  }
  return { units, gaps, skippedKnown };
}

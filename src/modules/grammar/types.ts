import { cefrLevels, type CefrLevel } from "../profile/types";

/**
 * Grammar lesson content, shared by the admin form, the learner library and roadmap step snapshots.
 * The database stores the JSON columns in snake_case; everything else uses the camelCase shapes below.
 */

export const grammarStatuses = ["DRAFT", "PUBLISHED", "ARCHIVED"] as const;
export type GrammarStatus = (typeof grammarStatuses)[number];

export const patternForms = ["AFFIRMATIVE", "NEGATIVE", "QUESTION"] as const;
export type PatternForm = (typeof patternForms)[number];

/** Keeps a lesson to about one screen. The admin form shows these as counters; the server enforces them. */
export const grammarLimits = {
  slug: 60,
  title: 80,
  explanation: 300,
  patterns: { min: 1, max: 4 },
  pattern: 80,
  meaningVi: 120,
  examples: { min: 1, max: 2 },
  exampleEn: 120,
  exampleVi: 160,
  mistakes: 3,
  mistakeText: 120,
  quiz: 3,
  quizPrompt: 160,
  quizOptions: { min: 2, max: 4 },
  quizOption: 60,
  quizExplain: 160,
  speakingQuestion: 160,
  speakingSample: 200,
  tags: 5,
  tag: 30,
} as const;

export type GrammarExample = { id: string; en: string; vi: string };
export type GrammarPattern = { id: string; form: PatternForm | null; pattern: string; meaningVi: string; examples: GrammarExample[] };
export type GrammarMistake = { wrong: string; correct: string; noteVi: string | null };
export type GrammarQuizQuestion = { prompt: string; options: string[]; answerIndex: number; explainVi: string | null };
export type GrammarSpeakingPrompt = { question: string; sample: { id: string; en: string; vi: string | null } };

export type GrammarLessonContent = {
  title: string;
  cefrLevel: CefrLevel;
  explanation: string;
  patterns: GrammarPattern[];
  commonMistakes: GrammarMistake[];
  quiz: GrammarQuizQuestion[];
  speakingPrompt: GrammarSpeakingPrompt | null;
};

/** What a page renders, and what a roadmap step stores at confirm. `version` is the lesson version it was read at. */
export type GrammarLessonSnapshot = GrammarLessonContent & { itemId: string; slug: string; version: number };

export type GrammarItemRow = GrammarLessonSnapshot & {
  topicId: string | null;
  tags: string[];
  status: GrammarStatus;
  createdAt: string;
  updatedAt: string;
};

type Json = Record<string, unknown>;
const str = (value: unknown) => (typeof value === "string" ? value : "");
const optional = (value: unknown) => (typeof value === "string" && value.trim() ? value : null);
const list = (value: unknown): Json[] => (Array.isArray(value) ? value.filter((entry): entry is Json => !!entry && typeof entry === "object") : []);

/** Reads the stored JSON columns. Malformed entries are dropped rather than trusted. */
export function contentFromDb(row: Json): GrammarLessonContent {
  const speaking = row.speaking_prompt && typeof row.speaking_prompt === "object" ? (row.speaking_prompt as Json) : null;
  const sample = speaking?.sample && typeof speaking.sample === "object" ? (speaking.sample as Json) : null;
  const level = str(row.cefr_level) as CefrLevel;
  return {
    title: str(row.title),
    cefrLevel: (cefrLevels as readonly string[]).includes(level) ? level : "A1",
    explanation: str(row.explanation),
    patterns: list(row.patterns).map((pattern) => ({
      id: str(pattern.id),
      form: (patternForms as readonly string[]).includes(str(pattern.form)) ? (pattern.form as PatternForm) : null,
      pattern: str(pattern.pattern),
      meaningVi: str(pattern.meaning_vi),
      examples: list(pattern.examples).map((example) => ({ id: str(example.id), en: str(example.en), vi: str(example.vi) })),
    })),
    commonMistakes: list(row.common_mistakes).map((mistake) => ({ wrong: str(mistake.wrong), correct: str(mistake.correct), noteVi: optional(mistake.note_vi) })),
    quiz: list(row.quiz).map((question) => ({
      prompt: str(question.prompt),
      options: Array.isArray(question.options) ? question.options.map(str) : [],
      answerIndex: typeof question.answer_index === "number" ? question.answer_index : 0,
      explainVi: optional(question.explain_vi),
    })),
    speakingPrompt: speaking && sample
      ? { question: str(speaking.question), sample: { id: str(sample.id), en: str(sample.en), vi: optional(sample.vi) } }
      : null,
  };
}

/** The JSON columns as the save RPC expects them. */
export function contentToDb(content: Omit<GrammarLessonContent, "title" | "cefrLevel">) {
  return {
    patterns: content.patterns.map((pattern) => ({
      id: pattern.id, form: pattern.form, pattern: pattern.pattern, meaning_vi: pattern.meaningVi,
      examples: pattern.examples.map((example) => ({ id: example.id, en: example.en, vi: example.vi })),
    })),
    common_mistakes: content.commonMistakes.map((mistake) => ({ wrong: mistake.wrong, correct: mistake.correct, note_vi: mistake.noteVi })),
    quiz: content.quiz.map((question) => ({
      prompt: question.prompt, options: question.options, answer_index: question.answerIndex, explain_vi: question.explainVi,
    })),
    speaking_prompt: content.speakingPrompt
      ? { question: content.speakingPrompt.question, sample: { id: content.speakingPrompt.sample.id, en: content.speakingPrompt.sample.en, vi: content.speakingPrompt.sample.vi } }
      : null,
  };
}

export function itemFromDb(row: Json): GrammarItemRow {
  return {
    ...contentFromDb(row),
    itemId: str(row.id),
    slug: str(row.slug),
    version: typeof row.version === "number" ? row.version : 1,
    topicId: optional(row.topic_id),
    tags: Array.isArray(row.tags) ? row.tags.map(str) : [],
    status: (grammarStatuses as readonly string[]).includes(str(row.status)) ? (row.status as GrammarStatus) : "DRAFT",
    createdAt: str(row.created_at),
    updatedAt: str(row.updated_at),
  };
}

export function toSnapshot(item: GrammarItemRow): GrammarLessonSnapshot {
  const { itemId, slug, version, title, cefrLevel, explanation, patterns, commonMistakes, quiz, speakingPrompt } = item;
  return { itemId, slug, version, title, cefrLevel, explanation, patterns, commonMistakes, quiz, speakingPrompt };
}

/** The English text of one playable sentence (an example or the speaking sample), or null. Used by TTS. */
export function findSentence(lesson: Pick<GrammarLessonContent, "patterns" | "speakingPrompt">, sentenceId: string): string | null {
  for (const pattern of lesson.patterns) {
    const example = pattern.examples.find((entry) => entry.id === sentenceId);
    if (example) return example.en.trim() || null;
  }
  const sample = lesson.speakingPrompt?.sample;
  return sample && sample.id === sentenceId ? sample.en.trim() || null : null;
}

/** Same rules as the database `grammar_publishable`. */
export function isPublishable(content: Pick<GrammarLessonContent, "explanation" | "patterns">): boolean {
  return content.explanation.trim() !== ""
    && content.patterns.length >= grammarLimits.patterns.min
    && content.patterns.length <= grammarLimits.patterns.max
    && content.patterns.every((pattern) => pattern.examples.length >= grammarLimits.examples.min);
}

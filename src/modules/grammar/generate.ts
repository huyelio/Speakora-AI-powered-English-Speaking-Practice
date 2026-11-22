import type { CefrLevel } from "../profile/types";
import { grammarLimits as limits } from "./types";

/**
 * AI drafting of grammar lessons for levels the library lacks (`npm run grammar:generate`). Pure: the script calls
 * OpenAI, validates the lesson with the admin form rules (`readCreateGrammar`) and saves it PUBLISHED, so roadmap steps
 * above A1 get a lesson without a manual review (decision 2026-11-21).
 */

const nullableString = { type: ["string", "null"] };
const example = { type: "object", additionalProperties: false, required: ["en", "vi"], properties: { en: { type: "string" }, vi: { type: "string" } } };

/** Structured output schema. Lengths and counts are stated in the instructions and enforced by `readCreateGrammar`. */
export const grammarLessonJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["point", "title", "explanation", "patterns", "commonMistakes", "quiz", "speakingPrompt"],
  properties: {
    point: { type: "string", description: "Short English name of the grammar point, e.g. 'past simple for finished trips'." },
    title: { type: "string" },
    explanation: { type: "string" },
    patterns: {
      type: "array",
      items: {
        type: "object", additionalProperties: false, required: ["form", "pattern", "meaningVi", "examples"],
        properties: {
          form: { type: ["string", "null"], enum: ["AFFIRMATIVE", "NEGATIVE", "QUESTION", null] },
          pattern: { type: "string" },
          meaningVi: { type: "string" },
          examples: { type: "array", items: example },
        },
      },
    },
    commonMistakes: {
      type: "array",
      items: { type: "object", additionalProperties: false, required: ["wrong", "correct", "noteVi"], properties: { wrong: { type: "string" }, correct: { type: "string" }, noteVi: nullableString } },
    },
    quiz: {
      type: "array",
      items: {
        type: "object", additionalProperties: false, required: ["prompt", "options", "answerIndex", "explainVi"],
        properties: { prompt: { type: "string" }, options: { type: "array", items: { type: "string" } }, answerIndex: { type: "integer" }, explainVi: nullableString },
      },
    },
    speakingPrompt: {
      type: "object", additionalProperties: false, required: ["question", "sample"],
      properties: { question: { type: "string" }, sample: example },
    },
  },
} as const;

export const grammarGenerationInstructions = [
  "You write one short grammar lesson for Vietnamese adults learning to speak English. The lesson supports speaking practice on the given topic at the given CEFR level.",
  "Pick one grammar point that a learner at that level needs to talk about the topic, and that is not in the list of points already covered.",
  `Write title, explanation, meaningVi, noteVi and explainVi in natural Vietnamese; patterns, examples, quiz prompts and options in English. Keep it to one screen:`,
  `title at most ${limits.title} characters; explanation at most ${limits.explanation}; ${limits.patterns.min}-${limits.patterns.max} patterns, each at most ${limits.pattern} characters with a meaningVi of at most ${limits.meaningVi}`,
  `and ${limits.examples.min}-${limits.examples.max} examples (English at most ${limits.exampleEn}, Vietnamese at most ${limits.exampleVi});`,
  `at most ${limits.mistakes} common mistakes (each text at most ${limits.mistakeText}); 2-${limits.quiz} quiz questions with ${limits.quizOptions.min}-${limits.quizOptions.max} options of at most ${limits.quizOption} characters, prompt at most ${limits.quizPrompt}, a correct 0-based answerIndex and explainVi at most ${limits.quizExplain};`,
  `a speaking question (at most ${limits.speakingQuestion}) with a sample answer (at most ${limits.speakingSample}) that uses the point.`,
  "Use simple, correct, natural sentences at the level; ___ marks a slot in a pattern. Do not copy an existing lesson.",
].join(" ");

export function grammarGenerationInput(input: { level: CefrLevel; topicName: string; coveredPoints: readonly string[] }): string {
  return [
    `CEFR level: ${input.level}`,
    `Topic: ${input.topicName}`,
    `Points already covered at this level: ${input.coveredPoints.length ? input.coveredPoints.join("; ") : "none"}`,
  ].join("\n");
}

/** Lowercase ASCII words joined by hyphens, for the lesson slug. */
export function slugify(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/** `b1-travel-past-simple`, cut to the slug limit on a word boundary. */
export function lessonSlug(level: CefrLevel, topicSlug: string, point: string): string {
  const full = slugify(`${level}-${topicSlug}-${point}`);
  if (full.length <= limits.slug) return full;
  return full.slice(0, limits.slug).replace(/-[^-]*$/, "");
}

type Generated = {
  point: string; title: string; explanation: string;
  patterns: { form: string | null; pattern: string; meaningVi: string; examples: { en: string; vi: string }[] }[];
  commonMistakes: { wrong: string; correct: string; noteVi: string | null }[];
  quiz: { prompt: string; options: string[]; answerIndex: number; explainVi: string | null }[];
  speakingPrompt: { question: string; sample: { en: string; vi: string } };
};

/** The admin create body for a generated lesson, PUBLISHED and tagged so admins can find AI lessons. */
export function lessonBody(output: unknown, meta: { level: CefrLevel; topicSlug: string; topicId: string }) {
  const lesson = output as Generated;
  if (!lesson || typeof lesson !== "object" || typeof lesson.point !== "string") throw new Error("Generated lesson has no point.");
  return {
    slug: lessonSlug(meta.level, meta.topicSlug, lesson.point),
    status: "PUBLISHED",
    topicId: meta.topicId,
    cefrLevel: meta.level,
    tags: ["ai-generated", meta.topicSlug.slice(0, limits.tag)],
    title: lesson.title,
    explanation: lesson.explanation,
    patterns: lesson.patterns,
    commonMistakes: lesson.commonMistakes,
    quiz: lesson.quiz,
    speakingPrompt: lesson.speakingPrompt,
  };
}

import { describe, expect, it } from "vitest";
import { AdminError } from "../admin/errors";
import { readCreateGrammar } from "../admin/grammar/input";
import { grammarGenerationInput, grammarLessonJsonSchema, lessonBody, lessonSlug, slugify } from "./generate";

const output = {
  point: "past simple for finished trips",
  title: "Kể chuyến đi đã qua",
  explanation: "Dùng quá khứ đơn để kể một chuyến đi đã kết thúc.",
  patterns: [
    { form: "AFFIRMATIVE", pattern: "I went to ___ last ___.", meaningVi: "Mình đã đi ___ vào ___ trước.", examples: [{ en: "I went to Da Lat last summer.", vi: "Mình đã đi Đà Lạt hè năm ngoái." }] },
    { form: "QUESTION", pattern: "Did you ___?", meaningVi: "Bạn có ___ không?", examples: [{ en: "Did you enjoy the trip?", vi: "Bạn có thích chuyến đi không?" }] },
  ],
  commonMistakes: [{ wrong: "I go there last year.", correct: "I went there last year.", noteVi: "Có last year thì dùng quá khứ." }],
  quiz: [{ prompt: "We ___ a boat tour yesterday.", options: ["take", "took", "taken"], answerIndex: 1, explainVi: "Yesterday đi với quá khứ đơn." }],
  speakingPrompt: { question: "Tell me about your last trip.", sample: { en: "I went to Hue with my family.", vi: "Mình đi Huế với gia đình." } },
};
const meta = { level: "A2" as const, topicSlug: "travel", topicId: "11111111-1111-4111-8111-111111111111" };

describe("grammar lesson generation", () => {
  it("turns a generated lesson into a valid PUBLISHED admin body, tagged as AI-written", () => {
    const lesson = readCreateGrammar(lessonBody(output, meta));
    expect(lesson).toMatchObject({
      slug: "a2-travel-past-simple-for-finished-trips", status: "PUBLISHED", cefrLevel: "A2", topicId: meta.topicId,
      tags: ["ai-generated", "travel"], title: "Kể chuyến đi đã qua",
    });
    expect(lesson.patterns).toHaveLength(2);
  });

  it("is rejected by the admin rules when it breaks the length limits", () => {
    expect(() => readCreateGrammar(lessonBody({ ...output, explanation: "x".repeat(400) }, meta))).toThrow(AdminError);
    expect(() => lessonBody({ title: "no point" }, meta)).toThrow();
  });

  it("makes ASCII slugs within the limit", () => {
    expect(slugify("Đi đâu, làm gì?")).toBe("di-dau-lam-gi");
    const long = lessonSlug("B2", "home-and-neighborhood", "comparing neighbourhoods with comparatives and superlatives in detail");
    expect(long.length).toBeLessThanOrEqual(60);
    expect(long).toMatch(/^b2-home-and-neighborhood-[a-z0-9-]+[a-z0-9]$/);
  });

  it("asks for one lesson per point not yet covered, with a strict schema", () => {
    expect(grammarGenerationInput({ level: "B1", topicName: "Work", coveredPoints: ["Thì hiện tại hoàn thành"] }))
      .toBe("CEFR level: B1\nTopic: Work\nPoints already covered at this level: Thì hiện tại hoàn thành");
    expect(grammarLessonJsonSchema.required).toEqual(expect.arrayContaining(["point", "patterns", "quiz", "speakingPrompt"]));
    expect(grammarLessonJsonSchema.additionalProperties).toBe(false);
  });
});

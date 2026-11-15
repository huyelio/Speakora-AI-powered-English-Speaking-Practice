import { describe, expect, it } from "vitest";
import { AdminError } from "../errors";
import { readCreateGrammar, readGrammarStatus, readUpdateGrammar, toGrammarRpcFields } from "./input";

const keptId = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

function lesson(overrides: Record<string, unknown> = {}) {
  return {
    slug: "present-simple",
    title: "Thì hiện tại đơn",
    cefrLevel: "a1",
    explanation: "Nói về thói quen và sự thật.",
    patterns: [{ form: "affirmative", pattern: "S + V(s/es)", meaningVi: "Ai đó làm gì", examples: [{ id: keptId, en: "She drinks tea.", vi: "Cô ấy uống trà." }] }],
    commonMistakes: [{ wrong: "She like tea.", correct: "She likes tea.", noteVi: "" }],
    quiz: [{ prompt: "He ___ coffee.", options: ["drink", "drinks"], answerIndex: 1, explainVi: "" }],
    speakingPrompt: { question: "What do you do every morning?", sample: { en: "I get up at six.", vi: "" } },
    ...overrides,
  };
}

function fieldsOf(run: () => unknown): Record<string, string> {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(AdminError);
    return ((error as AdminError).details as { fields: Record<string, string> }).fields;
  }
  throw new Error("expected an AdminError");
}

describe("readCreateGrammar", () => {
  it("normalises a complete lesson, keeps known sentence ids and gives new ones", () => {
    const input = readCreateGrammar(lesson());
    expect(input).toMatchObject({ slug: "present-simple", cefrLevel: "A1", status: "DRAFT", topicId: null });
    expect(input.patterns[0]).toMatchObject({ form: "AFFIRMATIVE", examples: [{ id: keptId }] });
    expect(input.patterns[0].id).toMatch(/^[0-9a-f-]{36}$/);
    expect(input.speakingPrompt?.sample.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(input.commonMistakes[0].noteVi).toBeNull();
    expect(input.quiz[0].explainVi).toBeNull();
  });

  it("treats an empty speaking block as no speaking prompt", () => {
    expect(readCreateGrammar(lesson({ speakingPrompt: { question: " ", sample: { en: "", vi: "" } } })).speakingPrompt).toBeNull();
  });

  it("lets a draft be incomplete but not a published lesson", () => {
    expect(readCreateGrammar(lesson({ explanation: "", patterns: [] })).patterns).toEqual([]);
    expect(fieldsOf(() => readCreateGrammar(lesson({ status: "PUBLISHED", patterns: [] })))).toHaveProperty("patterns");
    const noExample = [{ pattern: "S + V", meaningVi: "x", examples: [] }];
    expect(fieldsOf(() => readCreateGrammar(lesson({ status: "PUBLISHED", patterns: noExample })))).toHaveProperty("patterns");
  });

  it("enforces lengths and counts so a lesson stays short", () => {
    const fields = fieldsOf(() => readCreateGrammar(lesson({
      title: "x".repeat(81),
      patterns: Array.from({ length: 5 }, () => ({ pattern: "p", meaningVi: "m", examples: [{ en: "e", vi: "v" }, { en: "e", vi: "v" }, { en: "e", vi: "v" }] })),
      commonMistakes: Array.from({ length: 4 }, () => ({ wrong: "a", correct: "b" })),
      quiz: [{ prompt: "q", options: ["only one"], answerIndex: 0 }],
    })));
    expect(fields).toMatchObject({
      title: "Nội dung quá dài.",
      patterns: "Vượt quá số lượng cho phép.",
      "patterns.0.examples": "Vượt quá số lượng cho phép.",
      commonMistakes: "Vượt quá số lượng cho phép.",
      "quiz.0.options": "Vượt quá số lượng cho phép.",
    });
  });

  it("requires the text of every row and a valid answer", () => {
    const fields = fieldsOf(() => readCreateGrammar(lesson({
      patterns: [{ pattern: "", meaningVi: "", examples: [{ en: "", vi: "" }] }],
      quiz: [{ prompt: "", options: ["a", ""], answerIndex: 2 }],
    })));
    expect(Object.keys(fields)).toEqual(expect.arrayContaining([
      "patterns.0.pattern", "patterns.0.meaningVi", "patterns.0.examples.0.en", "patterns.0.examples.0.vi",
      "quiz.0.prompt", "quiz.0.options.1", "quiz.0.answerIndex",
    ]));
  });

  it("rejects a slug that is not lowercase kebab case, and a bad level or topic", () => {
    const fields = fieldsOf(() => readCreateGrammar(lesson({ slug: "Thì hiện tại", cefrLevel: "Z9", topicId: "nope" })));
    expect(fields).toMatchObject({ slug: expect.any(String), cefrLevel: "Lựa chọn chưa hợp lệ.", topicId: "Lựa chọn chưa hợp lệ." });
  });
});

describe("readUpdateGrammar", () => {
  it("needs the version and never carries a slug", () => {
    expect(fieldsOf(() => readUpdateGrammar(lesson()))).toHaveProperty("expectedVersion");
    const input = readUpdateGrammar(lesson({ expectedVersion: 3 }));
    expect(input.expectedVersion).toBe(3);
    expect(toGrammarRpcFields(input)).not.toHaveProperty("slug");
  });
});

describe("readGrammarStatus and toGrammarRpcFields", () => {
  it("only accepts PUBLISHED and ARCHIVED, never a move back to DRAFT", () => {
    expect(readGrammarStatus({ status: "published" })).toBe("PUBLISHED");
    expect(() => readGrammarStatus({ status: "DRAFT" })).toThrow(AdminError);
  });

  it("stores the JSON columns in snake_case", () => {
    const fields = toGrammarRpcFields(readCreateGrammar(lesson()));
    expect(fields.patterns[0]).toMatchObject({ meaning_vi: "Ai đó làm gì", examples: [{ id: keptId, en: "She drinks tea." }] });
    expect(fields.quiz[0]).toMatchObject({ answer_index: 1, explain_vi: null });
    expect(fields.common_mistakes[0]).toMatchObject({ note_vi: null });
  });
});

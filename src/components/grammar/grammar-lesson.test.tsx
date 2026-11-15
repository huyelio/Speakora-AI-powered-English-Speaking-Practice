import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { GrammarLessonContent } from "../../modules/grammar/types";
import { GrammarLesson, quizOptionStates } from "./grammar-lesson";

const lesson: GrammarLessonContent = {
  title: "Thì hiện tại đơn",
  cefrLevel: "A1",
  explanation: "Nói về thói quen và sự thật.",
  patterns: [{
    id: "p1", form: "AFFIRMATIVE", pattern: "S + V(s/es)", meaningVi: "Ai đó làm gì",
    examples: [{ id: "e1", en: "She drinks tea.", vi: "Cô ấy uống trà." }],
  }],
  commonMistakes: [{ wrong: "She like tea.", correct: "She likes tea.", noteVi: "Ngôi thứ ba thêm -s." }],
  quiz: [
    { prompt: "He ___ coffee.", options: ["drink", "drinks"], answerIndex: 1, explainVi: null },
    { prompt: "They ___ football.", options: ["play", "plays"], answerIndex: 0, explainVi: null },
  ],
  speakingPrompt: { question: "What do you do every morning?", sample: { id: "s1", en: "I get up at six.", vi: "Mình dậy lúc sáu giờ." } },
};

describe("GrammarLesson", () => {
  it("shows each pattern with its examples and form, then the optional parts", () => {
    const html = renderToStaticMarkup(<GrammarLesson lesson={lesson} audioUrl={(id) => `/tts/${id}`} footer={<button>Đã học</button>} />);
    expect(html).toContain("S + V(s/es)");
    expect(html).toContain("Khẳng định");
    expect(html).toContain("She drinks tea.");
    expect(html).toContain("Nghe: She drinks tea.");
    expect(html).toContain("Đã học");
  });

  it("shows the optional parts as tabs that say what they hold, with the first one open", () => {
    const html = renderToStaticMarkup(<GrammarLesson lesson={lesson} />);
    expect(html).toContain('role="tablist"');
    expect(html).toContain("Dễ sai · 1");
    expect(html).toContain("Kiểm tra nhanh · 2 câu");
    expect(html).toContain("Thử nói");
    expect(html).toMatch(/aria-selected="true"[^>]*>[\s\S]*?Dễ sai · 1/);
    // Only the open tab's content is rendered; the sample answer stays hidden until asked anyway.
    expect(html).toContain("<s>She like tea.</s>");
    expect(html).not.toContain("He ___ coffee.");
    expect(html).not.toContain("I get up at six.");
  });

  it("opens the first tab that exists when a lesson has no common mistakes", () => {
    const html = renderToStaticMarkup(<GrammarLesson lesson={{ ...lesson, commonMistakes: [] }} />);
    expect(html).toContain("Câu 1/2 · Tự kiểm tra, không lưu điểm");
    expect(html).toContain("He ___ coffee.");
    expect(html).not.toContain("Dễ sai");
  });

  it("has no play buttons without an audio source (admin preview)", () => {
    const html = renderToStaticMarkup(<GrammarLesson lesson={lesson} />);
    expect(html).not.toContain("gl-play");
  });

  it("leaves out empty optional parts", () => {
    const html = renderToStaticMarkup(<GrammarLesson lesson={{ ...lesson, commonMistakes: [], quiz: [], speakingPrompt: null }} />);
    expect(html).not.toMatch(/Dễ sai|Kiểm tra nhanh|Thử nói/);
  });
});

describe("quizOptionStates", () => {
  const question = lesson.quiz[0];

  it("colours nothing before an answer", () => {
    expect(quizOptionStates(question, null)).toEqual([undefined, undefined]);
  });

  it("marks the right answer, and the wrong pick when there is one", () => {
    expect(quizOptionStates(question, 1)).toEqual([undefined, "right"]);
    expect(quizOptionStates(question, 0)).toEqual(["wrong", "right"]);
  });
});

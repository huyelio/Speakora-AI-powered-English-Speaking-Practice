import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import { expect, it } from "vitest";
import type { PracticeResult } from "../../modules/practice/types";
import { ResultView } from "./result-view";

const criterion = { summary: "Nhận xét dựa trên transcript.", example: null };
const shared = {
  overallFeedback: "Bạn truyền đạt được ý chính.",
  strengths: ["Ý rõ ràng"],
  improvements: ["Nối ý tự nhiên hơn"],
  nextSteps: ["Luyện câu nối"],
  criteria: {
    fluencyCoherence: criterion,
    lexicalResource: criterion,
    grammaticalRangeAccuracy: criterion,
  },
};

it("renders only the compact CEFR check feedback and recommendation", () => {
  const html = renderToStaticMarkup(<ResultView answers={[]} principalKind="user" onContinue={() => {}} result={{
    mode: "GENERAL", ...shared, usefulPhrase: "Hidden ordinary phrase", recommendationTags: [],
    pronunciation: { available: false, summary: "Hidden pronunciation", practiceWords: [], status: "UNAVAILABLE", analyzedAnswerCount: 0, totalAnswerCount: 3, wordDetails: [] },
    quickCheck: { estimatedCefr: "B1", feedback: "Bạn diễn đạt ý rõ ràng.", recommendation: "Luyện thêm cách giải thích quan điểm." },
  }} />);
  expect(html).toContain("CEFR ước tính");
  expect(html).toContain("B1");
  expect(html).toContain("Bạn diễn đạt ý rõ ràng.");
  expect(html).toContain("Luyện thêm cách giải thích quan điểm.");
  expect(html).toContain("Bắt đầu học");
  expect(html).not.toContain("Hidden pronunciation");
  expect(html).not.toContain("Hidden ordinary phrase");
  expect(html).not.toContain("XP");
});

it("tells a guest the Quick Check result stays 24 hours and is not moved into an account", () => {
  const html = renderToStaticMarkup(<ResultView answers={[]} principalKind="guest" onRestart={() => {}} result={{
    mode: "GENERAL", ...shared, usefulPhrase: "", recommendationTags: [],
    pronunciation: { available: false, summary: "", practiceWords: [], status: "UNAVAILABLE", analyzedAnswerCount: 0, totalAnswerCount: 3, wordDetails: [] },
    quickCheck: { estimatedCefr: "A2", feedback: "Ổn.", recommendation: "Luyện thêm." },
  }} />);
  expect(html).toContain("A2");
  expect(html).toContain("Kết quả này chỉ lưu trong 24 giờ trên trình duyệt này và không chuyển vào tài khoản.");
  expect(html).toContain('href="/auth/sign-up"');
  expect(html).toContain("Làm lại");
  expect(html).not.toMatch(/Bắt đầu học|Tiếp tục thiết lập/);
});

function render(result: PracticeResult) {
  return renderToStaticMarkup(
    <ResultView answers={[]} principalKind="user" result={result} />,
  );
}

it("shows the IELTS estimate and transcript-only disclosure", () => {
  const html = render({ mode: "IELTS", estimatedBand: 6.5, ...shared });

  expect(html).toContain("6.5");
  expect(html).toContain("không phải điểm IELTS chính thức");
  expect(html).toContain("Phát âm");
});

it("hands General results to the transcript-centred view and keeps IELTS on its own layout", () => {
  const answers = [{ sessionQuestionId: "q1", answerId: "a1", sequenceNo: 1, questionType: "GENERAL", promptText: "Describe your day", transcript: "I went home.", audioUrl: "/audio" }];
  const general = renderToStaticMarkup(<ResultView answers={answers} principalKind="user" result={{
    mode: "GENERAL", ...shared, usefulPhrase: "", recommendationTags: [],
    pronunciation: { available: false, summary: "Unavailable", practiceWords: [], status: "UNAVAILABLE", analyzedAnswerCount: 0, totalAnswerCount: 1, wordDetails: [] },
  }} />);
  expect(general).toContain("class=\"stage result-stage gr\"");
  expect(general).toContain("I went home.");
  expect(general).not.toContain("Band");
  const ielts = renderToStaticMarkup(<ResultView result={{ mode: "IELTS", estimatedBand: 6.5, ...shared }} answers={answers} principalKind="user" />);
  expect(ielts).not.toContain("result-stage gr");
  expect(ielts).toContain("Transcript gốc");
  expect(ielts).toContain("I went home.");
});

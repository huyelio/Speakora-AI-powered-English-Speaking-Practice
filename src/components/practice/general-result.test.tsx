import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { AnswerReview, GeneralResultExperience, PracticeResult } from "../../modules/practice/types";
import { GeneralResult, transcriptSegments, type TranscriptFix } from "./general-result";

type General = Extract<PracticeResult, { mode: "GENERAL" }>;

const answers: AnswerReview[] = [
  { sessionQuestionId: "q1", answerId: "a1", sequenceNo: 1, questionType: "GENERAL", promptText: "Introduce yourself.", transcript: "Hi, I'm Min. I usually enjoy event like this because I meet new people.", audioUrl: "/api/audio/a1" },
  { sessionQuestionId: "q2", answerId: "a2", sequenceNo: 2, questionType: "GENERAL", promptText: "Where do you live?", transcript: "I live in Hanoi, which is noisy and great street food.", audioUrl: "/api/audio/a2" },
];

const experience: GeneralResultExperience = {
  rewards: { sessionXp: 75, totalXp: 75, level: 1 },
  dailyGoal: { completed: 3, target: 5, achieved: false },
  streak: { current: 0, longest: 0 },
  nextTopic: { slug: "daily-routine", name: "Daily Routine", level: "BEGINNER", reason: "WEAKNESS_MATCH" },
};

const result: General = {
  mode: "GENERAL",
  overallFeedback: "Bạn giao tiếp khá rõ ràng. Đôi lúc câu hơi dài.",
  strengths: ["Tự giới thiệu rõ ràng."],
  improvements: ["Rút gọn câu khi nói."],
  nextSteps: ["Luyện 3 mẫu giới thiệu ngắn."],
  criteria: {
    fluencyCoherence: { summary: "Bạn nói khá đều. Có lúc chuyển ý chưa gọn.", example: { original: "I usually enjoy event like this.", corrected: "I usually enjoy events like this." } },
    lexicalResource: { summary: "Từ vựng đủ dùng.", example: null },
    grammaticalRangeAccuracy: { summary: "Còn lỗi cấu trúc.", example: { original: "which is noisy and great street food", corrected: "which is lively and has great street food" } },
  },
  usefulPhrase: "I'm looking forward to practicing with all of you.",
  recommendationTags: [],
  pronunciation: {
    available: true, status: "ATTENTION", summary: "Một số từ cần chú ý", practiceWords: ["people"],
    analyzedAnswerCount: 2, totalAnswerCount: 2, clarity: "ATTENTION", fluency: "ATTENTION",
    wpm: 100, longPauseCount: 13, fillerCount: 0, repetitionCount: 0, examples: [],
    wordDetails: [{ word: "people", practiceReason: "SYLLABLE_ATTENTION", syllables: [
      { text: "peo", expectedIpa: "pi", detectedIpa: "bl", status: "ATTENTION", isMissing: false, isExtra: false },
      { text: "ple", expectedIpa: "pəl", detectedIpa: "pəl", status: "CLEAR", isMissing: false, isExtra: false },
    ] }],
  },
};

function render(overrides: Partial<General> = {}, props: Partial<React.ComponentProps<typeof GeneralResult>> = {}) {
  return renderToStaticMarkup(<GeneralResult result={{ ...result, ...overrides }} answers={answers} principalKind="user" experience={experience} {...props} />);
}

describe("GeneralResult", () => {
  it("opens on a short summary, one next action and the three tiles, without a band", () => {
    const html = render();
    expect(html).toContain("Bạn đã truyền đạt được ý, giờ hãy làm lời nói rõ và liền mạch hơn.");
    expect(html).toContain("Bạn giao tiếp khá rõ ràng.");
    expect(html).toContain("Hạn chế dừng quá lâu giữa các ý");
    expect(html).toContain('href="/topics/daily-routine"');
    expect(html).toContain("Luyện tiếp: Daily Routine");
    expect(html).toMatch(/gr-tile-num">1<\/span>.*từ cần luyện phát âm/);
    expect(html).toMatch(/gr-tile-num">13<\/span>.*khoảng dừng dài/);
    expect(html).toMatch(/gr-tile-num">2<\/span>.*câu nên sửa/);
    expect(html).toContain("100 từ/phút · 0 từ đệm");
    expect(html).not.toContain("Band");
  });

  it("marks the correction quote and the words to practise in the first answer and shows its correction", () => {
    const html = render();
    expect(html).toContain('class="gr-fix fix-fluencyCoherence is-active"');
    expect(html).toContain("I usually enjoy event like this<sup");
    expect(html).toContain('aria-label="Nghe cách đọc people"');
    expect(html).toContain("I usually enjoy events like this.");
    expect(html).toContain("Từ cần luyện theo phân tích audio");
    // Only the selected answer is rendered as a transcript.
    expect(html).not.toContain("I live in Hanoi");
    expect(html).toContain('aria-selected="true"');
  });

  it("keeps every detail available but collapsed", () => {
    const html = render();
    expect(html.match(/aria-expanded="false"/g)).toHaveLength(6);
    expect(html.match(/inert=""/g)).toHaveLength(6);
    expect(html).toContain("Bạn giao tiếp khá rõ ràng. Đôi lúc câu hơi dài.");
    expect(html).toContain("Bạn đọc:");
    expect(html).toContain("/bl/");
    expect(html).toContain("Bạn có 13 khoảng dừng dài.");
    expect(html).toContain("Còn lỗi cấu trúc.");
    expect(html).toContain("Rút gọn câu khi nói.");
    expect(html).toContain("I&#x27;m looking forward to practicing with all of you.");
    expect(html).toContain("+75 XP");
    expect(html).toContain("Giúp luyện thêm điểm cần cải thiện vừa được ghi nhận.");
  });

  it("drops empty tiles and explains missing audio, criteria and rewards for an older session", () => {
    const html = render({
      criteria: null,
      nextSteps: ["Luyện câu nối."],
      pronunciation: { available: false, summary: "Unavailable", practiceWords: [], status: "UNAVAILABLE", analyzedAnswerCount: 0, totalAnswerCount: 2, wordDetails: [] },
    }, { experience: null });
    expect(html).not.toContain("gr-tiles");
    expect(html).not.toContain("gr-fix ");
    expect(html).toContain("Bạn đã hoàn thành trọn vẹn phần luyện nói.");
    expect(html).toContain("Luyện câu nối.");
    expect(html).toContain('href="/speaking?tab=topics"');
    expect(html).toContain("Phiên này chưa có dữ liệu phân tích audio.");
    expect(html).toContain("Chưa có nhận xét theo tiêu chí cho phiên này.");
    expect(html).toContain("Tiến độ thưởng hiện chưa tải được.");
    expect(html).toContain("Không có câu nào cần sửa trong câu trả lời này.");
  });

  it("offers a new session to guests", () => {
    expect(render({}, { principalKind: "guest", onRestart: () => {} })).toContain("Luyện phiên mới");
    expect(render()).not.toContain("Luyện phiên mới");
  });
});

describe("transcriptSegments", () => {
  const fix = (original: string): TranscriptFix => ({ key: "grammaticalRangeAccuracy", label: "Ngữ pháp", summary: "", original, corrected: null });

  it("finds a quote regardless of case and its final full stop, and words only as whole words", () => {
    const segments = transcriptSegments("People say I Like It a lot. peoples too.", [fix("i like it.")], ["people"]);
    expect(segments).toEqual([
      { text: "People", word: true },
      { text: " say " },
      { text: "I Like It", fix: 0 },
      { text: " a lot. peoples too." },
    ]);
  });

  it("marks words inside a quote and skips quotes that are missing or overlap an earlier one", () => {
    const segments = transcriptSegments("meet new people today", [fix("new people"), fix("people today"), fix("not here")], ["people"]);
    expect(segments).toEqual([
      { text: "meet " },
      { text: "new ", fix: 0 },
      { text: "people", fix: 0, word: true },
      { text: " today" },
    ]);
  });
});

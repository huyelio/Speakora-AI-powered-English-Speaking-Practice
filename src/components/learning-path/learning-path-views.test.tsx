import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

import { RoadmapCta, RoadmapTodayCard } from "../dashboard/roadmap-today-card";
import { defaultT } from "../../i18n/translate";
import { catalogUnits } from "../../modules/learning-path/catalog";
import { buildOverview, mapSteps } from "../../modules/learning-path/overview";
import type { Completion, LaunchState } from "../../modules/learning-path/step-status";
import { catalogVersionOf, snapshotUnits } from "../../modules/learning-path/test-fixtures";
import type { StoredStep } from "../../modules/learning-path/types";
import { CurrentStepCard } from "./current-step-card";
import { RoadmapOverview } from "./roadmap-overview";
import { StepDetail } from "./step-detail";

const steps: StoredStep[] = snapshotUnits.slice(0, 3).map((unit, index) => ({
  id: `00000000-0000-4000-8000-00000000000${index + 1}`, roadmap_id: "r1", unit_id: unit.id, unit_version: 1,
  order_index: index + 1, selection_reason: "GOAL_MATCH", snapshot: unit,
}));
const roadmap = { id: "r1", goalCode: "DAILY_COMMUNICATION", contentLevel: "A1", minutesPerDay: 15, revision: 1, createdAt: "2026-11-01T00:00:00Z" } as const;
const graded: LaunchState = {
  launchId: "l1", stepId: steps[0].id, activityId: "A1_GREETINGS_SPEAKING", activityVersion: 1, sessionId: "s1",
  sessionStatus: "COMPLETED", hasAssessment: true, recommendationTags: ["GRAMMAR"], createdAt: "2026-11-04T00:00:00Z",
};
const done = (activityId: string, completionSource: Completion["completionSource"] = "ACKNOWLEDGED"): Completion =>
  ({ activityId, activityVersion: catalogVersionOf(activityId), completionSource, completedAt: "2026-11-04T00:00:00Z" });
const stepOneDone = [done("A1_GREETINGS_VOCAB"), done("A1_GREETINGS_GRAMMAR"), done("A1_GREETINGS_SPEAKING", "SOURCE_SESSION")];

describe("learning path views", () => {
  it("shows one today card for the current step, the review hint and the map, without level claims", () => {
    const overview = buildOverview({ roadmap, steps, launches: [graded], completions: [...stepOneDone, done("A1_INTRO_VOCAB")] });
    const html = renderToStaticMarkup(<RoadmapOverview overview={overview} />);
    expect(html).toContain("Bước 2: Giới thiệu bản thân");
    expect(html).toContain("Đã xong 1/3 bước");
    expect(html).toContain("Gợi ý ôn: học bài ngữ pháp của Bước 1");
    expect(html).toContain(`href="/learning-path/steps/${steps[1].id}#A1_INTRO_GRAMMAR"`);
    expect(html.match(/lp-today-card/g)).toHaveLength(1);
    expect(html).not.toMatch(/Đạt A1|Thông thạo/);
  });

  it("points the main button at the next unfinished task and says when speaking is being assessed", () => {
    const [current] = mapSteps([steps[0]], true, [done("A1_GREETINGS_VOCAB"), done("A1_GREETINGS_GRAMMAR")],
      [{ ...graded, sessionStatus: "PROCESSING", hasAssessment: false }]);
    const html = renderToStaticMarkup(<CurrentStepCard step={current} review={null} t={defaultT} />);
    expect(html).toContain("Đang chấm bài");
    expect(html).toContain("Bài nói đang được chấm");
    expect(html).not.toContain("a5-btn");
  });

  it("numbers the required tasks, previews the questions and groups the optional extras", () => {
    const [step] = mapSteps([steps[1]], true, [done("A1_INTRO_VOCAB")], []);
    const html = renderToStaticMarkup(<StepDetail step={{ ...step, speakingPrompts: ["Where do you live?"] }} t={defaultT} />);
    expect(html).toContain("Làm lần lượt 3 việc");
    expect(html.match(/Mình đã học xong/g)).toHaveLength(1);
    expect(html).toContain("chủ đề Giao tiếp xã hội");
    expect(html).toContain("Where do you live?");
    expect(html).toContain("Luyện thêm");
    expect(html).toContain("Làm quen ở bữa tiệc");
    expect(html).not.toContain("social-situations:");
  });

  it("shows waiting and feedback states without launch buttons on an archived roadmap", () => {
    const archived = mapSteps([steps[0]], false, [], [graded])[0];
    const html = renderToStaticMarkup(<StepDetail step={archived} t={defaultT} />);
    expect(html).toContain("Xem phản hồi");
    expect(html).toContain("Bước này thuộc lộ trình cũ");
    expect(html).not.toMatch(/Luyện lại|Mình đã học xong/);
  });

  it("keeps the current step on the earliest unfinished step when a later one was started", () => {
    const five: StoredStep[] = snapshotUnits.slice(0, 5).map((unit, index) => ({
      id: `00000000-0000-4000-8000-00000000001${index + 1}`, roadmap_id: "r1", unit_id: unit.id, unit_version: 1,
      order_index: index + 1, selection_reason: "GOAL_MATCH", snapshot: unit,
    }));
    const stepTwoDone = [done("A1_INTRO_VOCAB"), done("A1_INTRO_GRAMMAR"), done("A1_INTRO_SPEAKING", "SOURCE_SESSION")];
    // Steps 1-2 done, step 3 untouched, step 5's vocabulary done ahead.
    const overview = buildOverview({ roadmap, steps: five, launches: [], completions: [...stepOneDone, ...stepTwoDone, done("A1_FOOD_VOCAB")] });
    expect(overview.currentStepId).toBe(five[2].id);
    expect(overview.steps[4].status).toBe("IN_PROGRESS");
    const html = renderToStaticMarkup(<RoadmapOverview overview={overview} />);
    expect(html).toContain("Bước 3: Nói về gia đình");
    expect(html).toContain("--walked:0.6");
    expect(html).toContain("Đã xong 2/5 bước");
  });

  it("asks for a vocabulary practice instead of a one-click confirmation", () => {
    const [step] = mapSteps([steps[0]], true, [], []);
    const html = renderToStaticMarkup(<StepDetail step={step} t={defaultT} />);
    expect(html).toContain("Luyện 8 từ này");
    expect(html).toContain('aria-label="Nghe cách đọc hello"');
    expect(html.match(/Mình đã học xong/g)).toHaveLength(1); // the grammar lesson only
  });

  it("opens only the task to do now; finished and later tasks fold to one line that says what is inside", () => {
    const [step] = mapSteps([steps[0]], true, [done("A1_GREETINGS_VOCAB")], []);
    const html = renderToStaticMarkup(<StepDetail step={step} t={defaultT} />);
    expect(html).toMatch(/id="A1_GREETINGS_VOCAB-body" class="lp-activity-body" hidden=""/);
    expect(html).toMatch(/id="A1_GREETINGS_GRAMMAR-body" class="lp-activity-body">/);
    expect(html).toMatch(/id="A1_GREETINGS_SPEAKING-body" class="lp-activity-body" hidden=""/);
    expect(html).toContain("Làm tiếp · 4 phút");
    expect(html).toContain("8 từ");
    expect(html).toContain("3 câu");
    expect(html).toContain("Đã xong 1/3.");
  });

  it("shows the step's snapshotted grammar lesson with step audio, and still renders an old roadmap's patterns", () => {
    const [step] = mapSteps([steps[0]], true, [], []);
    const html = renderToStaticMarkup(<StepDetail step={step} t={defaultT} />);
    expect(html).toContain("Hello, I&#x27;m Nam.");
    expect(html).toContain("Nghe: Hello, I&#x27;m Nam.");

    const legacyUnit = { ...catalogUnits[0], activities: catalogUnits[0].activities.map((activity) => activity.type === "GRAMMAR_TIP"
      ? { ...activity, version: 1, source: { kind: "INLINE" as const }, preview: { patterns: [{ pattern: "Nice to meet you.", vi: "Rất vui được gặp bạn.", examples: ["Nice to meet you, too."] }] } }
      : activity) };
    const [legacy] = mapSteps([{ ...steps[0], snapshot: legacyUnit }], true, [], []);
    const legacyHtml = renderToStaticMarkup(<StepDetail step={legacy} t={defaultT} />);
    expect(legacyHtml).toContain("lp-patterns");
    expect(legacyHtml).toContain("Nice to meet you, too.");
  });

  it("reuses the today card on the home page, and offers a CTA without a roadmap", () => {
    const overview = buildOverview({ roadmap, steps, launches: [], completions: [] });
    const html = renderToStaticMarkup(<RoadmapTodayCard model={{ step: overview.steps[0], review: null, completedSteps: 0, totalSteps: 3 }} />);
    expect(html).toContain("Bước 1: Chào hỏi cơ bản");
    expect(html).toContain('href="/learning-path"');
    expect(renderToStaticMarkup(<RoadmapCta />)).toContain('href="/learning-path"');
  });
});

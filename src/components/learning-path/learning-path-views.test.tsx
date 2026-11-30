import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

import { RoadmapCta, RoadmapTodayCard } from "../dashboard/roadmap-today-card";
import { defaultT } from "../../i18n/translate";
import { catalogUnits } from "../../modules/learning-path/catalog";
import { buildOverview, mapSteps } from "../../modules/learning-path/overview";
import type { Completion, LaunchState } from "../../modules/learning-path/step-status";
import { catalogVersionOf, reviewWeakness, snapshotUnits } from "../../modules/learning-path/test-fixtures";
import { planToday } from "../../modules/learning-path/today-plan";
import type { StoredStep } from "../../modules/learning-path/types";
import { CelebrationOverlay } from "./celebration";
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
  sessionStatus: "COMPLETED", hasAssessment: true, createdAt: "2026-11-04T00:00:00Z",
};
/** The graded session s1 shows a recurring grammar weakness. */
const weakGrammar = reviewWeakness({ s1: ["GRAMMAR"] });
const done = (activityId: string, completionSource: Completion["completionSource"] = "ACKNOWLEDGED"): Completion =>
  ({ activityId, activityVersion: catalogVersionOf(activityId), completionSource, completedAt: "2026-11-04T00:00:00Z" });
const stepOneDone = [done("A1_GREETINGS_VOCAB"), done("A1_GREETINGS_GRAMMAR"), done("A1_GREETINGS_SPEAKING", "SOURCE_SESSION")];

describe("learning path views", () => {
  it("shows one today card for the current step, the review hint and the map, without level claims", () => {
    const overview = buildOverview({ roadmap, steps, launches: [graded], completions: [...stepOneDone, done("A1_INTRO_VOCAB")], weakness: weakGrammar });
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
    expect(html.match(/role="tab"/g)).toHaveLength(3);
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

  it("shows one task at a time, opening the first unfinished one, with a tab that marks what is done", () => {
    const [step] = mapSteps([steps[0]], true, [done("A1_GREETINGS_VOCAB")], []);
    const html = renderToStaticMarkup(<StepDetail step={step} t={defaultT} />);
    expect(html).toMatch(/<section id="A1_GREETINGS_VOCAB" role="tabpanel"[^>]*hidden=""/);
    expect(html).toMatch(/<section id="A1_GREETINGS_GRAMMAR" role="tabpanel"[^>]*class="a5-panel lp-task">/);
    expect(html).toMatch(/<section id="A1_GREETINGS_SPEAKING" role="tabpanel"[^>]*hidden=""/);
    expect(html).toMatch(/id="A1_GREETINGS_GRAMMAR-tab" aria-selected="true"/);
    expect(html).toMatch(/id="A1_GREETINGS_VOCAB-tab"[^>]*class="lp-task-tab is-done"/);
    expect(html).toMatch(/id="A1_GREETINGS_SPEAKING-tab"[^>]*class="lp-task-tab is-todo"/);
    // Tabs carry only the task name: no minutes, no description of the step.
    expect(html).not.toMatch(/\d+ phút/);
    expect(html).not.toContain(step.objective);
    expect(html).toContain("Đã xong 1/3 việc");
    // The finished task offers the next one; a task never says "Làm tiếp" before it was started.
    expect(html).toContain("Tiếp: Học bài ngữ pháp");
    expect(html).not.toContain("Làm tiếp");
  });

  it("says what comes next once a step is complete", () => {
    const [step] = mapSteps([steps[0]], true, stepOneDone, [graded]);
    const next = { id: steps[1].id, orderIndex: 2, title: "Giới thiệu bản thân" };
    const html = renderToStaticMarkup(<StepDetail step={{ ...step, nextStep: next }} t={defaultT} />);
    expect(html).toContain("Bạn đã hoàn thành bước này");
    expect(html).toContain(`href="/learning-path/steps/${steps[1].id}"`);
    expect(html).toContain("Sang Bước 2: Giới thiệu bản thân");
    expect(renderToStaticMarkup(<StepDetail step={{ ...step, nextStep: null }} t={defaultT} />)).toContain("Đây là bước cuối của lộ trình");
    expect(renderToStaticMarkup(<StepDetail step={mapSteps([steps[0]], true, [], [])[0]} t={defaultT} />)).not.toContain("Bạn đã hoàn thành bước này");
  });

  it("does not suggest other tasks while the last one, speaking, is being assessed", () => {
    const waiting = { ...graded, sessionStatus: "PROCESSING" as const, hasAssessment: false };
    const [last] = mapSteps([steps[0]], true, [done("A1_GREETINGS_VOCAB"), done("A1_GREETINGS_GRAMMAR")], [waiting]);
    expect(renderToStaticMarkup(<StepDetail step={last} t={defaultT} />)).toContain("Bước sẽ hoàn thành khi có kết quả");
    const [early] = mapSteps([steps[0]], true, [], [waiting]);
    expect(renderToStaticMarkup(<StepDetail step={early} t={defaultT} />)).toContain("học tiếp phần khác");
  });

  it("celebrates a task with its XP, and a step with the bonus, a level-up and the next step", () => {
    const reward = { stepId: steps[0].id, activityId: "A1_GREETINGS_VOCAB", activityXp: 10, stepXp: 0, stepCompleted: false, totalXp: 130, level: 1, previousLevel: 1 };
    const task = renderToStaticMarkup(<CelebrationOverlay reward={reward} taskType="VOCAB" stepOrder={1}
      nextTask={{ id: "A1_GREETINGS_GRAMMAR", type: "GRAMMAR_TIP" }} nextStep={null} onContinue={() => {}} />);
    expect(task).toContain('role="dialog"');
    expect(task).toContain("Xong: Học từ vựng!");
    expect(task).toContain('aria-label="+10 XP"');
    expect(task).toContain("Còn 120 XP để lên cấp 2");
    expect(task).toContain("Tiếp: Học bài ngữ pháp");

    const stepReward = { ...reward, activityId: "A1_GREETINGS_SPEAKING", stepXp: 30, stepCompleted: true, totalXp: 260, level: 2, previousLevel: 1 };
    const step = renderToStaticMarkup(<CelebrationOverlay reward={stepReward} taskType="SPEAKING" stepOrder={1} nextTask={null}
      nextStep={{ id: steps[1].id, orderIndex: 2, title: "Giới thiệu bản thân" }} onContinue={() => {}} />);
    expect(step).toContain("Hoàn thành Bước 1!");
    expect(step).toContain('aria-label="+40 XP"');
    expect(step).toContain("10 XP việc học + 30 XP thưởng hoàn thành bước");
    expect(step).toContain("Lên cấp 2!");
    expect(step).toContain("Sang Bước 2: Giới thiệu bản thân");

    const replay = renderToStaticMarkup(<CelebrationOverlay reward={{ ...reward, activityXp: 0 }} taskType="VOCAB" stepOrder={1}
      nextTask={null} nextStep={null} onContinue={() => {}} />);
    expect(replay).not.toContain("XP\"");
    expect(replay).not.toContain("lp-celebrate-xp");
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

  it("shows today's plan with a next-step tag, the done state and the over-budget offer, without minute counts (report §3.4.2)", () => {
    const today = "2026-11-21";
    const day = (completions: Completion[], minutes: number, previous = [] as ReturnType<typeof planToday>["items"]) => {
      const overview = buildOverview({ roadmap: { ...roadmap, minutesPerDay: minutes }, steps, launches: [], completions });
      const plan = planToday({ steps: overview.steps, currentStepId: overview.currentStepId, minutesPerDay: minutes, previous, reviewsDone: [], today, localDate: (iso) => iso.slice(0, 10) });
      return { step: overview.steps.find((step) => step.id === overview.currentStepId)!, plan };
    };
    const wide = day([], 30);
    let html = renderToStaticMarkup(<CurrentStepCard step={wide.step} review={null} plan={wide.plan} t={defaultT} />);
    expect(html).not.toMatch(/phút/);
    expect(html.match(/<li/g)).toHaveLength(4);
    expect(html).toContain('class="lp-plan-step">Bước 2<');
    expect(html).toContain(`href="/learning-path/steps/${steps[0].id}#A1_GREETINGS_VOCAB"`);

    const tight = day([done("A1_GREETINGS_VOCAB"), done("A1_GREETINGS_GRAMMAR")], 5);
    html = renderToStaticMarkup(<CurrentStepCard step={tight.step} review={null} plan={tight.plan} t={defaultT} />);
    expect(html).toContain("Hôm nay chưa có việc vừa thời gian bạn chọn.");
    expect(html).toContain("Học vượt dự kiến: Luyện nói");

    const vocabToday = { ...done("A1_GREETINGS_VOCAB"), completedAt: `${today}T01:00:00Z` };
    const finished = day([vocabToday], 5);
    html = renderToStaticMarkup(<CurrentStepCard step={finished.step} review={null} plan={finished.plan} t={defaultT} />);
    expect(html).toContain("Xong kế hoạch hôm nay");
    expect(html).toContain("Học thêm: Học bài ngữ pháp");
    expect(html).not.toMatch(/phút/);
  });

  it("shows a review box on a done task the latest speaking feedback points at, and a new-session review for speaking (report §3.6)", () => {
    const launches: LaunchState[] = [graded];
    const weakness = reviewWeakness({ s1: ["GRAMMAR", "FLUENCY"] });
    const [step] = mapSteps([steps[0]], true, stepOneDone, launches, [], weakness);
    const html = renderToStaticMarkup(<StepDetail step={step} t={defaultT} />);
    expect(html).toContain("Ôn lại theo nhận xét bài nói");
    expect(html).toContain("bạn nên củng cố ngữ pháp");
    expect(html).toContain("Mình đã ôn xong");
    expect(html).toContain("Luyện lại để ôn");

    const [reviewed] = mapSteps([steps[0]], true, stepOneDone, launches, [
      { sourceSessionId: "s1", targetActivityId: "A1_GREETINGS_GRAMMAR" }, { sourceSessionId: "s1", targetActivityId: "A1_GREETINGS_SPEAKING" },
    ], weakness);
    expect(renderToStaticMarkup(<StepDetail step={reviewed} t={defaultT} />)).not.toContain("Ôn lại theo nhận xét bài nói");
  });
  it("lists the weak words of a pronunciation review, with a practice button only when the words can be practised", () => {
    const weakness = reviewWeakness({ s1: [{ skill: "PRONUNCIATION", words: ["three", "think"] }] });
    const [step] = mapSteps([steps[0]], true, stepOneDone, [graded], [], weakness);
    const withPractice = {
      ...step,
      activities: step.activities.map((view) => view.review ? { ...view, review: { ...view.review, practiceAvailable: true } } : view),
    };
    let html = renderToStaticMarkup(<StepDetail step={withPractice} t={defaultT} />);
    expect(html).toContain("Ôn phát âm theo bài nói");
    expect(html).toContain("bạn nên luyện lại các từ: think, three.");
    expect(html).toContain("Luyện các từ này");

    html = renderToStaticMarkup(<StepDetail step={step} t={defaultT} />);
    expect(html).toContain("think, three");
    expect(html).not.toContain("Luyện các từ này");
    expect(html).toContain("Các từ này chưa có bài luyện phát âm trong kho");
  });
});

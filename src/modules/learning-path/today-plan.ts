import type { ActivityType, ReviewSkillTag } from "./catalog/types";
import type { ReviewDone } from "./review";
import type { ActivityDto, StepDto } from "./types";

/**
 * "Hôm nay học gì?" as a daily plan fitted to the learner's minutes (report §3.4.1–3.4.3, UC-13 step 5, 5a, 5b).
 * Pure: the repository stores the result per learner and local day, so what was planned stays put during the day.
 */

export const MAX_PLAN_ITEMS = 4;

export type PlanItem = {
  /** Stable within the day: the same activity or review always has the same key. */
  key: string;
  kind: "ACTIVITY" | "REVIEW";
  stepId: string;
  stepOrder: number;
  activityId: string;
  activityVersion: number;
  activityType: ActivityType;
  estimatedMinutes: number;
  reason: "REVIEW" | "CONTINUE" | "NEW";
  state: "PLANNED" | "DONE" | "CANCELLED";
  doneAt: string | null;
  reviewTag?: ReviewSkillTag;
  sourceSessionId?: string;
};

export type TodayPlan = {
  minutesPerDay: number;
  /** Estimated minutes of the items done today; an estimate, never measured time. */
  usedMinutes: number;
  remainingMinutes: number;
  /** Every item, cancelled ones included for history; the card hides cancelled items. */
  items: PlanItem[];
  /** When nothing planned is left: the next thing the learner may choose to do anyway ("Học vượt dự kiến"). */
  extra: PlanItem | null;
};

type Candidate = Omit<PlanItem, "state" | "doneAt">;

const activityKey = (stepId: string, activityId: string) => `ACTIVITY:${stepId}:${activityId}`;
const reviewKey = (sourceSessionId: string, activityId: string) => `REVIEW:${sourceSessionId}:${activityId}`;

function candidateOf(step: StepDto, view: ActivityDto, reason: Candidate["reason"]): Candidate {
  return {
    key: activityKey(step.id, view.activity.id), kind: "ACTIVITY", stepId: step.id, stepOrder: step.orderIndex,
    activityId: view.activity.id, activityVersion: view.activity.version, activityType: view.activity.type,
    estimatedMinutes: view.activity.estimatedMinutes, reason,
  };
}

/** Required work of a step not done yet, in the step's order; speaking being assessed cannot be worked on now. */
function openWork(step: StepDto): ActivityDto[] {
  return step.activities
    .filter((view) => view.activity.required && view.status !== "DONE" && view.assessmentStatus !== "WAITING_ASSESSMENT")
    .sort((left, right) => left.activity.orderIndex - right.activity.orderIndex);
}

/** Knowledge first, then speaking ("1–2 việc kiến thức + 1 việc luyện nói"), each in the step's order. */
function knowledgeFirst(views: ActivityDto[]): ActivityDto[] {
  return [...views.filter((view) => view.activity.type !== "SPEAKING"), ...views.filter((view) => view.activity.type === "SPEAKING")];
}

/**
 * Builds or reconciles today's plan. Done and cancelled items stay as they are. Planned items that are now done
 * become DONE; the rest is chosen again: at most one review first, then the current step's open work, then the next
 * step's, only once the current step's open work is all in the plan. An item joins only when its minutes fit what is
 * left; speaking is never split; at most four items are active. A planned item no longer chosen is CANCELLED.
 */
export function planToday(input: {
  steps: readonly StepDto[];
  currentStepId: string | null;
  minutesPerDay: number;
  previous: readonly PlanItem[];
  reviewsDone: readonly ReviewDone[];
  /** Today's date in the learner's timezone, and that timezone, to count work done today outside the plan. */
  today: string;
  localDate: (iso: string) => string;
}): TodayPlan {
  const { steps, minutesPerDay } = input;
  const byStep = new Map(steps.map((step) => [step.id, step]));
  const viewOf = (stepId: string, activityId: string) => byStep.get(stepId)?.activities.find((view) => view.activity.id === activityId);
  const reviewed = new Set(input.reviewsDone.map((review) => `${review.sourceSessionId}:${review.targetActivityId}`));

  // 1. Keep history; mark planned items that are done now.
  const items: PlanItem[] = input.previous.map((item) => {
    if (item.state !== "PLANNED") return item;
    const view = viewOf(item.stepId, item.activityId);
    if (item.kind === "ACTIVITY" && view?.status === "DONE") return { ...item, state: "DONE", doneAt: view.completedAt ?? input.today };
    if (item.kind === "REVIEW" && reviewed.has(`${item.sourceSessionId}:${item.activityId}`)) return { ...item, state: "DONE", doneAt: input.today };
    return item;
  });

  const current = input.currentStepId ? byStep.get(input.currentStepId) ?? null : null;
  const next = current ? steps.find((step) => step.orderIndex === current.orderIndex + 1) ?? null : null;

  // Work on the current or next step finished today without the plan still uses today's minutes.
  for (const step of [current, next]) {
    for (const view of step?.activities ?? []) {
      if (!view.activity.required || view.status !== "DONE" || !view.completedAt || input.localDate(view.completedAt) !== input.today) continue;
      if (items.some((item) => item.key === activityKey(step!.id, view.activity.id))) continue;
      if (items.filter((item) => item.state !== "CANCELLED").length >= MAX_PLAN_ITEMS) break;
      items.push({ ...candidateOf(step!, view, step === current ? "CONTINUE" : "NEW"), state: "DONE", doneAt: view.completedAt });
    }
  }

  const usedMinutes = items.filter((item) => item.state === "DONE").reduce((sum, item) => sum + item.estimatedMinutes, 0);
  let remaining = Math.max(0, minutesPerDay - usedMinutes);
  let active = items.filter((item) => item.state !== "CANCELLED").length;

  // 2. Candidates in priority order.
  const candidates: Candidate[] = [];
  const reviewTarget = steps.flatMap((step) => step.activities.filter((view) => view.review).map((view) => ({ step, view })))
    .sort((left, right) => left.step.orderIndex - right.step.orderIndex)[0];
  // One review a day: a done one blocks the next suggestion; a planned one is offered again so it can keep its place.
  const hasReviewToday = items.some((item) => item.kind === "REVIEW" && item.state === "DONE");
  if (reviewTarget && !hasReviewToday) {
    const { step, view } = reviewTarget;
    const review = view.review!;
    // Before the activity is done, doing it is the review (the server records both), so it is planned as work instead.
    // An untracked activity (PRONUNCIATION) is never done, so its review is planned as it is.
    if ((view.status === "DONE" || !view.tracked) && review.assessmentStatus !== "WAITING_ASSESSMENT") {
      candidates.push({ ...candidateOf(step, view, "REVIEW"), key: reviewKey(review.sourceSessionId, view.activity.id), kind: "REVIEW",
        reviewTag: review.tag, sourceSessionId: review.sourceSessionId });
    }
  }
  const currentWork = current ? knowledgeFirst(openWork(current)).map((view) => candidateOf(current, view, "CONTINUE")) : [];
  const nextWork = next ? knowledgeFirst(openWork(next)).map((view) => candidateOf(next, view, "NEW")) : [];

  // 3. Choose: planned items keep their place when they are chosen again; new ones are appended.
  const chosen = new Set<string>();
  const planned = new Map(items.filter((item) => item.state === "PLANNED").map((item) => [item.key, item]));
  active -= planned.size;
  const pick = (candidate: Candidate) => {
    if (chosen.has(candidate.key) || items.some((item) => item.key === candidate.key && item.state === "DONE")) return true;
    if (active >= MAX_PLAN_ITEMS || candidate.estimatedMinutes > remaining) return false;
    chosen.add(candidate.key);
    active += 1;
    remaining -= candidate.estimatedMinutes;
    if (planned.has(candidate.key)) return true;
    // A task cancelled earlier today and chosen again (say, after the minutes went up) is planned again in place.
    const cancelled = items.findIndex((item) => item.key === candidate.key && item.state === "CANCELLED");
    if (cancelled >= 0) items[cancelled] = { ...items[cancelled], state: "PLANNED" };
    else items.push({ ...candidate, state: "PLANNED", doneAt: null });
    return true;
  };
  for (const candidate of candidates) pick(candidate);
  const currentAllIn = currentWork.map(pick).every(Boolean);
  if (currentAllIn) nextWork.forEach(pick);

  // 4. Planned items not chosen again are cancelled, and kept.
  const result = items.map((item) => (item.state === "PLANNED" && !chosen.has(item.key) ? { ...item, state: "CANCELLED" as const } : item));

  // The next step is not open yet while the current step's work does not all fit.
  const left = [...candidates, ...currentWork, ...(currentAllIn || !currentWork.length ? nextWork : [])].filter((candidate) => !chosen.has(candidate.key)
    && !result.some((item) => item.key === candidate.key && item.state === "DONE"));
  const stillPlanned = result.some((item) => item.state === "PLANNED");
  const nothingDone = !result.some((item) => item.state === "DONE");
  // Nothing fits and nothing is done: offer the shortest. Today's plan is finished: offer what comes next.
  const extraCandidate = stillPlanned || !left.length ? null
    : nothingDone ? [...left].sort((a, b) => a.estimatedMinutes - b.estimatedMinutes)[0] : left[0];

  return {
    minutesPerDay,
    usedMinutes,
    remainingMinutes: Math.max(0, minutesPerDay - usedMinutes),
    items: result,
    extra: extraCandidate ? { ...extraCandidate, state: "PLANNED", doneAt: null } : null,
  };
}

/** True when the reconciled plan differs from what is stored, so the repository writes only real changes. */
export function planChanged(stored: readonly PlanItem[] | null, plan: TodayPlan): boolean {
  return JSON.stringify(stored ?? null) !== JSON.stringify(plan.items);
}

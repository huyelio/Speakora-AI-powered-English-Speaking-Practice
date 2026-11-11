import { deriveReviewSuggestions } from "./review";
import {
  currentStepIndex, deriveActivityView, derivePageState, deriveStepStatus,
  type Completion, type LaunchState,
} from "./step-status";
import type { LearningPathOverview, ReviewDto, RoadmapSummary, StepDto, StoredStep } from "./types";

/** Builds step DTOs from the stored snapshots, never from the live catalog (spec §7.6). */
export function mapSteps(steps: readonly StoredStep[], roadmapActive: boolean, completions: readonly Completion[], launches: readonly LaunchState[]): StepDto[] {
  const reviewTargets = new Set(deriveReviewSuggestions(steps.map((step) => ({ stepId: step.id, unit: step.snapshot })), launches)
    .map((suggestion) => `${suggestion.stepId}:${suggestion.targetActivityId}`));
  return [...steps].sort((left, right) => left.order_index - right.order_index).map((step) => {
    const views = step.snapshot.activities.map((activity) => deriveActivityView(activity, completions, launches));
    return {
      id: step.id,
      roadmapId: step.roadmap_id,
      roadmapActive,
      unitId: step.unit_id,
      orderIndex: step.order_index,
      title: step.snapshot.title,
      objective: step.snapshot.objective,
      reason: step.selection_reason,
      status: deriveStepStatus(views),
      reviewSuggested: views.some((view) => reviewTargets.has(`${step.id}:${view.activity.id}`)),
      activities: views.map((view) => ({
        ...view,
        canAcknowledge: roadmapActive && view.status !== "DONE" && (view.activity.type === "VOCAB" || view.activity.type === "GRAMMAR_TIP"),
        canLaunch: roadmapActive && view.activity.type === "SPEAKING",
      })),
    };
  });
}

/**
 * Read-only overview: page state, steps, the current step and at most one review suggestion. "Hôm nay học gì?" is
 * the current step's required activities, so a learner finishes one step before the next one is suggested.
 */
export function buildOverview(input: {
  roadmap: RoadmapSummary | null;
  steps: readonly StoredStep[];
  completions: readonly Completion[];
  launches: readonly LaunchState[];
}): LearningPathOverview {
  const { roadmap } = input;
  if (!roadmap) {
    return { pageState: "EMPTY", roadmap: null, progress: { completedSteps: 0, totalSteps: 0 }, currentStepId: null, steps: [], review: null };
  }
  const steps = mapSteps(input.steps, true, input.completions, input.launches);
  const statuses = steps.map((step) => step.status);
  const current = currentStepIndex(statuses);
  const [first] = deriveReviewSuggestions(input.steps.map((step) => ({ stepId: step.id, unit: step.snapshot })), input.launches)
    .sort((left, right) => steps.findIndex((step) => step.id === left.stepId) - steps.findIndex((step) => step.id === right.stepId));
  const reviewStep = first ? steps.find((step) => step.id === first.stepId) : undefined;
  const target = reviewStep?.activities.find((activity) => activity.activity.id === first.targetActivityId);
  const review: ReviewDto | null = reviewStep && target ? {
    stepId: reviewStep.id, stepOrder: reviewStep.orderIndex, stepTitle: reviewStep.title, targetActivityId: target.activity.id,
    targetType: target.activity.type, tag: first.tag, sourceSessionId: first.sourceSessionId,
  } : null;
  return {
    pageState: derivePageState(true, statuses),
    roadmap,
    progress: { completedSteps: statuses.filter((status) => status === "COMPLETED").length, totalSteps: steps.length },
    currentStepId: current === null ? null : steps[current].id,
    steps,
    review,
  };
}

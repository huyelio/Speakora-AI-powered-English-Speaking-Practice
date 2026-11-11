import type { CefrLevel } from "../profile/types";
import type { CatalogActivity, CatalogUnit, ReviewSkillTag, RoadmapGoalCode } from "./catalog/types";
import type { ContentGap, SelectionReason } from "./select-units";
import type { ActivityView, PageState, StepStatus } from "./step-status";

export type RoadmapSettings = { goalCode: RoadmapGoalCode; contentLevel: CefrLevel; minutesPerDay: number };

export type PreviewStep = {
  unitId: string;
  orderIndex: number;
  title: string;
  objective: string;
  reason: SelectionReason;
  activityTypes: CatalogActivity["type"][];
  estimatedMinutes: number;
};

export type RoadmapPreview = {
  pageState: "READY" | "NO_CONTENT";
  steps: PreviewStep[];
  gaps: ContentGap[];
  availableChoices: { goalCode: RoadmapGoalCode; contentLevel: CefrLevel }[];
};

export type ActivityDto = ActivityView & {
  /** Only VOCAB and GRAMMAR_TIP of the ACTIVE roadmap may be marked "Đã học". */
  canAcknowledge: boolean;
  /** SPEAKING of the ACTIVE roadmap may be launched. */
  canLaunch: boolean;
};

export type StepDto = {
  id: string;
  roadmapId: string;
  roadmapActive: boolean;
  unitId: string;
  orderIndex: number;
  title: string;
  objective: string;
  reason: SelectionReason;
  status: StepStatus;
  reviewSuggested: boolean;
  activities: ActivityDto[];
  /** Prompts of the SPEAKING activity, read from the bank for the step page only, so learners see what they will answer. */
  speakingPrompts?: string[];
};

export type ReviewDto = {
  stepId: string;
  stepOrder: number;
  stepTitle: string;
  targetActivityId: string;
  targetType: CatalogActivity["type"];
  tag: ReviewSkillTag;
  sourceSessionId: string;
};

export type RoadmapSummary = RoadmapSettings & { id: string; revision: number; createdAt: string };

export type LearningPathOverview = {
  pageState: PageState;
  roadmap: RoadmapSummary | null;
  progress: { completedSteps: number; totalSteps: number };
  currentStepId: string | null;
  steps: StepDto[];
  /** At most one suggestion, shown inside the current-step card. */
  review: ReviewDto | null;
};

export type StoredStep = {
  id: string;
  roadmap_id: string;
  unit_id: string;
  unit_version: number;
  order_index: number;
  selection_reason: SelectionReason;
  snapshot: CatalogUnit;
};

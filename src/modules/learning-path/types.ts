import type { CefrLevel } from "../profile/types";
import type { CatalogActivity, CatalogUnit, ReviewSkillTag, RoadmapGoalCode } from "./catalog/types";
import type { ReviewWord } from "./review";
import type { ContentGap, SelectionReason } from "./select-units";
import type { ActivityView, PageState, StepStatus } from "./step-status";
import type { TodayPlan } from "./today-plan";

export type RoadmapSettings = { goalCode: RoadmapGoalCode; contentLevel: CefrLevel; minutesPerDay: number };

export type PreviewStep = {
  unitId: string;
  orderIndex: number;
  title: string;
  objective: string;
  reason: SelectionReason;
  /** The step's topic is one the learner picked in their profile. */
  preferredTopic: boolean;
  activityTypes: CatalogActivity["type"][];
  estimatedMinutes: number;
};

export type RoadmapPreview = {
  pageState: "READY" | "NO_CONTENT";
  steps: PreviewStep[];
  gaps: ContentGap[];
  /** Generated steps left out because the learner already finished their required work. */
  skippedKnown: number;
  availableChoices: { goalCode: RoadmapGoalCode; contentLevel: CefrLevel }[];
};

export type ActivityDto = ActivityView & {
  /** Only VOCAB and GRAMMAR_TIP of the ACTIVE roadmap may be marked "Đã học". */
  canAcknowledge: boolean;
  /** SPEAKING of the ACTIVE roadmap may be launched. */
  canLaunch: boolean;
  /** An open review suggestion for this activity (report §3.6), with the review session already launched for it. */
  review: ActivityReview | null;
};

export type ActivityReview = {
  tag: ReviewSkillTag;
  sourceSessionId: string;
  /** SPEAKING only: the latest REVIEW session for this suggestion and its state. */
  sessionId: string | null;
  assessmentStatus: ActivityView["assessmentStatus"];
  inProgress: boolean;
  /** PRONUNCIATION only: the weak words to practise, and whether any of them can be practised from the word bank. */
  words?: ReviewWord[];
  practiceAvailable?: boolean;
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
  /** The following step of the same roadmap, for the step page's "Sang bước tiếp theo"; null on the last step. */
  nextStep?: { id: string; orderIndex: number; title: string } | null;
};

/**
 * XP granted by one roadmap completion: +10 for the task and +30 more when it finished the step. 0 on a replay.
 * Totals are read after the grant, so `previousLevel < level` means this completion levelled the learner up.
 */
export type RoadmapReward = {
  stepId: string;
  activityId: string;
  activityXp: number;
  stepXp: number;
  stepCompleted: boolean;
  totalXp: number;
  level: number;
  previousLevel: number;
};

export type ReviewDto = {
  stepId: string;
  stepOrder: number;
  stepTitle: string;
  targetActivityId: string;
  targetType: CatalogActivity["type"];
  tag: ReviewSkillTag;
  sourceSessionId: string;
  /** PRONUNCIATION only, as on `ActivityReview`. */
  words?: ReviewWord[];
  practiceAvailable?: boolean;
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
  /** Today's plan fitted to the daily minutes (report §3.4.2); null without a roadmap. */
  today: TodayPlan | null;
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

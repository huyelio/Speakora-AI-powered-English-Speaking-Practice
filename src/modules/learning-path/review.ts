import { reviewSkillTags, type CatalogUnit, type ReviewSkillTag } from "./catalog/types";
import type { LaunchState } from "./step-status";

export type ReviewSuggestion = {
  stepId: string;
  targetActivityId: string;
  tag: ReviewSkillTag;
  sourceSessionId: string;
};

export type ReviewStep = { stepId: string; unit: CatalogUnit };

/**
 * Stateless review suggestions (spec UC-L04, simplified): for each assigned step, read the skill tags of the latest
 * graded session launched from the roadmap for its SPEAKING activity, and suggest the activity the unit maps the tag
 * to. Topic tags (TRAVEL, WORK…) never suggest anything, and free-practice sessions are never read. A newer graded
 * session without the tag clears the suggestion, so nothing needs saving. One suggestion per target activity.
 */
export function deriveReviewSuggestions(steps: readonly ReviewStep[], launches: readonly LaunchState[]): ReviewSuggestion[] {
  const suggestions: ReviewSuggestion[] = [];
  for (const { stepId, unit } of steps) {
    const speaking = unit.activities.find((activity) => activity.type === "SPEAKING");
    if (!speaking) continue;
    const graded = launches
      .filter((launch) => launch.activityId === speaking.id && launch.activityVersion === speaking.version
        && launch.sessionStatus === "COMPLETED" && launch.hasAssessment)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt) || right.launchId.localeCompare(left.launchId))[0];
    if (!graded) continue;
    const seen = new Set<string>();
    for (const tag of reviewSkillTags) {
      const target = unit.reviewMap[tag];
      if (!target || seen.has(target) || !graded.recommendationTags.includes(tag)) continue;
      seen.add(target);
      suggestions.push({ stepId, targetActivityId: target, tag, sourceSessionId: graded.sessionId });
    }
  }
  return suggestions;
}

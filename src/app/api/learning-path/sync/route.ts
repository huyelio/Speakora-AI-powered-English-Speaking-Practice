import { roadmapRequest } from "../../../../modules/learning-path/http";
import { reconcileTodayPlan, syncCompletions } from "../../../../modules/learning-path/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Records speaking completions and reviews the database can verify, then builds or reconciles today's plan; takes no
 * input from the client. A failed plan save never hides recorded rewards: the plan is reconciled again on the next visit.
 */
export async function POST() {
  return roadmapRequest(async (userId) => {
    const result = await syncCompletions(userId);
    const planned = await reconcileTodayPlan(userId).catch((error: unknown) => {
      console.error("Unable to reconcile today's learning plan.", error);
      return false;
    });
    return { ...result, updated: result.updated + (planned ? 1 : 0) };
  });
}

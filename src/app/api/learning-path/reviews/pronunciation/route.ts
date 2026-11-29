import { readJson, readPronunciationReview, roadmapRequest } from "../../../../../modules/learning-path/http";
import { startPronunciationReview } from "../../../../../modules/learning-path/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * "Luyện các từ này" for a pronunciation review: opens (or resumes) a word pronunciation session of the suggested
 * words. The review itself is recorded by the sync once that session is completed; no XP.
 */
export async function POST(request: Request) {
  return roadmapRequest(async (userId) => {
    const { stepId } = readPronunciationReview(await readJson(request));
    return startPronunciationReview(userId, stepId);
  });
}

import { readJson, readReview, roadmapRequest } from "../../../../modules/learning-path/http";
import { acknowledgeReview } from "../../../../modules/learning-path/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** "Mình đã ôn xong" for a vocabulary (with a passed practice) or grammar review suggestion; no XP. */
export async function POST(request: Request) {
  return roadmapRequest(async (userId) => acknowledgeReview(userId, readReview(await readJson(request))));
}

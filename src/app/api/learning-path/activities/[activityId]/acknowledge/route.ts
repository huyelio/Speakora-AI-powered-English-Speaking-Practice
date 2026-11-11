import { readActivityId, readJson, readStepAction, roadmapRequest } from "../../../../../../modules/learning-path/http";
import { acknowledgeActivity } from "../../../../../../modules/learning-path/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** "Đã học" for VOCAB and GRAMMAR_TIP only. */
export async function POST(request: Request, { params }: { params: Promise<{ activityId: string }> }) {
  return roadmapRequest(async (userId) => {
    const activityId = readActivityId((await params).activityId);
    return acknowledgeActivity(userId, readStepAction(await readJson(request)).stepId, activityId);
  });
}

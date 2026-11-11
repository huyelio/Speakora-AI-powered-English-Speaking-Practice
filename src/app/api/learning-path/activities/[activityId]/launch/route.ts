import { readActivityId, readJson, readLaunch, roadmapRequest } from "../../../../../../modules/learning-path/http";
import { launchSpeaking } from "../../../../../../modules/learning-path/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Starts or resumes the speaking session assigned to this activity; the server picks the questions. */
export async function POST(request: Request, { params }: { params: Promise<{ activityId: string }> }) {
  return roadmapRequest(async (userId) => {
    const activityId = readActivityId((await params).activityId);
    return launchSpeaking(userId, { ...readLaunch(await readJson(request)), activityId });
  });
}

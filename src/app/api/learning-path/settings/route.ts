import { readJson, readMinutesUpdate, roadmapRequest } from "../../../../modules/learning-path/http";
import { updateRoadmapMinutes } from "../../../../modules/learning-path/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Daily minutes only; a goal or level change goes through preview and confirm. */
export async function PATCH(request: Request) {
  return roadmapRequest(async (userId) => {
    const input = readMinutesUpdate(await readJson(request));
    return updateRoadmapMinutes(userId, input.minutesPerDay, input.expectedRevision);
  });
}

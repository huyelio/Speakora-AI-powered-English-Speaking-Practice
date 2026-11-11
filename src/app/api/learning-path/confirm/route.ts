import { readConfirm, readJson, roadmapRequest } from "../../../../modules/learning-path/http";
import { confirmRoadmap } from "../../../../modules/learning-path/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Recomputes and saves the roadmap; a retried request id returns the roadmap it created. */
export async function POST(request: Request) {
  return roadmapRequest(async (userId) => confirmRoadmap(userId, readConfirm(await readJson(request))));
}

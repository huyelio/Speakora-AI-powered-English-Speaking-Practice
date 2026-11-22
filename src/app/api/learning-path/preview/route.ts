import { readJson, readSettings, roadmapRequest } from "../../../../modules/learning-path/http";
import { previewRoadmap } from "../../../../modules/learning-path/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Computes the roadmap the settings would give; writes nothing. */
export async function POST(request: Request) {
  return roadmapRequest(async (userId) => previewRoadmap(userId, readSettings(await readJson(request))));
}

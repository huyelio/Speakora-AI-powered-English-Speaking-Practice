import { roadmapRequest } from "../../../../modules/learning-path/http";
import { syncCompletions } from "../../../../modules/learning-path/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Records speaking completions the database can verify; takes no input from the client. */
export async function POST() {
  return roadmapRequest(syncCompletions);
}

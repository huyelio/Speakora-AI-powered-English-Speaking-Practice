import { adminRequest } from "../../../../modules/admin/http";
import { listLearners } from "../../../../modules/admin/learners";
import { readLearnerFilters } from "../../../../modules/admin/learners-filters";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return adminRequest(() => listLearners(readLearnerFilters(new URL(request.url).searchParams)));
}

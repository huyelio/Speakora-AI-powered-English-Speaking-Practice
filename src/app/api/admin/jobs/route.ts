import { adminRequest } from "../../../../modules/admin/http";
import { listJobs } from "../../../../modules/admin/jobs";
import { readJobFilters } from "../../../../modules/admin/jobs-filters";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return adminRequest(() => listJobs(readJobFilters(new URL(request.url).searchParams)));
}

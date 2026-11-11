import { JobsView } from "../../../components/admin/jobs-view";
import { AdminError } from "../../../modules/admin/errors";
import { listJobs } from "../../../modules/admin/jobs";
import { readJobFilters, type JobFilters } from "../../../modules/admin/jobs-filters";

export const dynamic = "force-dynamic";

export default async function AdminJobsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  let filters: JobFilters;
  let invalidFilters = false;
  try {
    filters = readJobFilters(await searchParams);
  } catch (error) {
    if (!(error instanceof AdminError)) throw error;
    filters = readJobFilters({});
    invalidFilters = true;
  }
  return <JobsView result={await listJobs(filters)} filters={filters} invalidFilters={invalidFilters} />;
}

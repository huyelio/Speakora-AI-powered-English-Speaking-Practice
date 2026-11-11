import { notFound } from "next/navigation";
import { LearnersView } from "../../../components/admin/learners-view";
import { getAdminPrincipal } from "../../../modules/admin/auth";
import { AdminError } from "../../../modules/admin/errors";
import { listLearners } from "../../../modules/admin/learners";
import { readLearnerFilters, type LearnerFilters } from "../../../modules/admin/learners-filters";

export const dynamic = "force-dynamic";

export default async function AdminLearnersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const admin = await getAdminPrincipal();
  if (!admin) notFound();
  let filters: LearnerFilters;
  let invalidFilters = false;
  try {
    filters = readLearnerFilters(await searchParams);
  } catch (error) {
    if (!(error instanceof AdminError)) throw error;
    filters = readLearnerFilters({});
    invalidFilters = true;
  }
  return <LearnersView result={await listLearners(filters)} filters={filters} currentAdminId={admin.userId} invalidFilters={invalidFilters} />;
}

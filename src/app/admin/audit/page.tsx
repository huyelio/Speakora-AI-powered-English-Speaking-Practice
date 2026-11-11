import { AuditView } from "../../../components/admin/audit-view";
import { listAuditEntries } from "../../../modules/admin/audit";
import { readAuditFilters, type AuditFilters } from "../../../modules/admin/audit-filters";
import { AdminError } from "../../../modules/admin/errors";

export const dynamic = "force-dynamic";

export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  let filters: AuditFilters;
  let invalidFilters = false;
  try {
    filters = readAuditFilters(await searchParams);
  } catch (error) {
    if (!(error instanceof AdminError)) throw error;
    filters = readAuditFilters({});
    invalidFilters = true;
  }
  return <AuditView result={await listAuditEntries(filters)} filters={filters} invalidFilters={invalidFilters} />;
}

import { listAuditEntries } from "../../../../modules/admin/audit";
import { readAuditFilters } from "../../../../modules/admin/audit-filters";
import { adminRequest } from "../../../../modules/admin/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return adminRequest(() => listAuditEntries(readAuditFilters(new URL(request.url).searchParams)));
}

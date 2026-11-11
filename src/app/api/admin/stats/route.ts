import { adminRequest } from "../../../../modules/admin/http";
import { getDashboardStats } from "../../../../modules/admin/stats";
import { readStatWindow } from "../../../../modules/admin/stats-map";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return adminRequest(() => getDashboardStats(readStatWindow(new URL(request.url).searchParams.get("days"))));
}

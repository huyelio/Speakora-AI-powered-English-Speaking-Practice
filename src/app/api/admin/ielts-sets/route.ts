import { readJsonBody, adminRequest } from "../../../../modules/admin/http";
import { readIeltsSetFilters } from "../../../../modules/admin/ielts-sets/filters";
import { readCreateIeltsSet } from "../../../../modules/admin/ielts-sets/input";
import { createIeltsSet, listIeltsSets } from "../../../../modules/admin/ielts-sets/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return adminRequest(() => listIeltsSets(readIeltsSetFilters(new URL(request.url).searchParams)));
}

export function POST(request: Request) {
  return adminRequest(async (admin) => ({ item: await createIeltsSet(admin.userId, readCreateIeltsSet(await readJsonBody(request))) }), 201);
}

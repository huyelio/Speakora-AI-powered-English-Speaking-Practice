import { adminRequest, readJsonBody, requireUuid } from "../../../../../modules/admin/http";
import { readUpdateIeltsSet } from "../../../../../modules/admin/ielts-sets/input";
import { deleteIeltsSet, getIeltsSet, updateIeltsSet } from "../../../../../modules/admin/ielts-sets/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };
const notFound = "Không tìm thấy bộ đề.";

export function GET(_request: Request, { params }: Context) {
  return adminRequest(async () => ({ item: await getIeltsSet(requireUuid((await params).id, notFound)) }));
}

export function PATCH(request: Request, { params }: Context) {
  return adminRequest(async (admin) => ({
    item: await updateIeltsSet(admin.userId, requireUuid((await params).id, notFound), readUpdateIeltsSet(await readJsonBody(request))),
  }));
}

/** Only an unused DRAFT; the database refuses anything else with IN_USE. */
export function DELETE(_request: Request, { params }: Context) {
  return adminRequest(async (admin) => {
    await deleteIeltsSet(admin.userId, requireUuid((await params).id, notFound));
    return { deleted: true };
  });
}

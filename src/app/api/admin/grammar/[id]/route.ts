import { readUpdateGrammar } from "../../../../../modules/admin/grammar/input";
import { deleteGrammar, getGrammar, updateGrammar } from "../../../../../modules/admin/grammar/repository";
import { adminRequest, readJsonBody, requireUuid } from "../../../../../modules/admin/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };
const notFound = "Không tìm thấy bài ngữ pháp.";

export function GET(_request: Request, { params }: Context) {
  return adminRequest(async () => getGrammar(requireUuid((await params).id, notFound)));
}

export function PATCH(request: Request, { params }: Context) {
  return adminRequest(async (admin) => ({
    item: await updateGrammar(admin.userId, requireUuid((await params).id, notFound), readUpdateGrammar(await readJsonBody(request))),
  }));
}

/** Only an unused DRAFT; the database refuses anything else with IN_USE. */
export function DELETE(_request: Request, { params }: Context) {
  return adminRequest(async (admin) => {
    await deleteGrammar(admin.userId, requireUuid((await params).id, notFound));
    return { deleted: true };
  });
}

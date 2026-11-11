import { adminRequest, readJsonBody, requireUuid } from "../../../../../modules/admin/http";
import { readUpdateWord } from "../../../../../modules/admin/vocabulary/input";
import { getWord, updateWord } from "../../../../../modules/admin/vocabulary/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };
const notFound = "Không tìm thấy từ vựng.";

export function GET(_request: Request, { params }: Context) {
  return adminRequest(async () => getWord(requireUuid((await params).id, notFound)));
}

export function PATCH(request: Request, { params }: Context) {
  return adminRequest(async (admin) => ({
    word: await updateWord(admin.userId, requireUuid((await params).id, notFound), readUpdateWord(await readJsonBody(request))),
  }));
}

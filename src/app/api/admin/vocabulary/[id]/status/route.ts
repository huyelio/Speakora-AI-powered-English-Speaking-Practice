import { adminRequest, readJsonBody, requireUuid } from "../../../../../../modules/admin/http";
import { readWordStatus } from "../../../../../../modules/admin/vocabulary/input";
import { setWordStatus } from "../../../../../../modules/admin/vocabulary/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRequest(async (admin) => {
    const id = requireUuid((await params).id, "Không tìm thấy từ vựng.");
    return { word: await setWordStatus(admin.userId, id, readWordStatus(await readJsonBody(request))) };
  });
}

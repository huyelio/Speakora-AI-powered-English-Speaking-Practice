import { adminRequest, readJsonBody, requireUuid } from "../../../../../../modules/admin/http";
import { readIeltsSetStatus } from "../../../../../../modules/admin/ielts-sets/input";
import { setIeltsSetStatus } from "../../../../../../modules/admin/ielts-sets/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRequest(async (admin) => {
    const id = requireUuid((await params).id, "Không tìm thấy bộ đề.");
    return { item: await setIeltsSetStatus(admin.userId, id, readIeltsSetStatus(await readJsonBody(request))) };
  });
}

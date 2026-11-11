import { adminRequest, readJsonBody, requireUuid } from "../../../../../../modules/admin/http";
import { setTopicActive } from "../../../../../../modules/admin/topics";
import { readTopicActive } from "../../../../../../modules/admin/topics-input";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRequest(async (admin) => {
    const id = requireUuid((await params).id, "Không tìm thấy chủ đề.");
    return setTopicActive(admin.userId, id, readTopicActive(await readJsonBody(request)));
  });
}

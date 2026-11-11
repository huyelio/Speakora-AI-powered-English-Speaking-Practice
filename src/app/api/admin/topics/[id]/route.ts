import { adminRequest, readJsonBody, requireUuid } from "../../../../../modules/admin/http";
import { getTopic, updateTopic } from "../../../../../modules/admin/topics";
import { readUpdateTopic } from "../../../../../modules/admin/topics-input";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };
const notFound = "Không tìm thấy chủ đề.";

export function GET(_request: Request, { params }: Context) {
  return adminRequest(async () => ({ topic: await getTopic(requireUuid((await params).id, notFound)) }));
}

export function PATCH(request: Request, { params }: Context) {
  return adminRequest(async (admin) => updateTopic(admin.userId, requireUuid((await params).id, notFound), readUpdateTopic(await readJsonBody(request))));
}

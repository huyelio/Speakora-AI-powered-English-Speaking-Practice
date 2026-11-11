import { adminRequest, requireUuid } from "../../../../../../modules/admin/http";
import { unlockLearner } from "../../../../../../modules/admin/learners";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRequest(async (admin) => unlockLearner(admin.userId, requireUuid((await params).id, "Không tìm thấy người học.")));
}

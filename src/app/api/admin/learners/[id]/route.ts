import { adminRequest, requireUuid } from "../../../../../modules/admin/http";
import { getLearner, listLockHistory } from "../../../../../modules/admin/learners";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRequest(async () => {
    const id = requireUuid((await params).id, "Không tìm thấy người học.");
    const [learner, lockHistory] = await Promise.all([getLearner(id), listLockHistory(id)]);
    return { learner, lockHistory };
  });
}

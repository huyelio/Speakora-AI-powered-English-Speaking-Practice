import { adminRequest, readJsonBody, requireUuid } from "../../../../../../modules/admin/http";
import { lockLearner } from "../../../../../../modules/admin/learners";
import { readLockReason } from "../../../../../../modules/admin/learners-filters";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Admins cannot lock themselves or another admin; the RPC enforces it (409). */
export function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRequest(async (admin) => {
    const id = requireUuid((await params).id, "Không tìm thấy người học.");
    return lockLearner(admin.userId, id, readLockReason(await readJsonBody(request)));
  });
}

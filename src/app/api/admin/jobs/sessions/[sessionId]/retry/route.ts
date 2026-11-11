import { AdminError } from "../../../../../../../modules/admin/errors";
import { adminRequest } from "../../../../../../../modules/admin/http";
import { isUuid } from "../../../../../../../modules/admin/ids";
import { retrySessionJobs } from "../../../../../../../modules/admin/jobs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function POST(_request: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  return adminRequest(async (admin) => {
    const { sessionId } = await params;
    if (!isUuid(sessionId)) throw new AdminError("NOT_FOUND", "Không tìm thấy phiên luyện.", 404);
    return retrySessionJobs(admin.userId, sessionId.toLowerCase());
  });
}

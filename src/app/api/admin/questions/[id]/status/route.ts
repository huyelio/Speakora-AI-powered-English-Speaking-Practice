import { adminRequest, readJsonBody, requireUuid } from "../../../../../../modules/admin/http";
import { readStatus } from "../../../../../../modules/admin/questions/input";
import { setQuestionStatus } from "../../../../../../modules/admin/questions/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRequest(async (admin) => {
    const id = requireUuid((await params).id);
    return { question: await setQuestionStatus(admin.userId, id, readStatus(await readJsonBody(request))) };
  });
}

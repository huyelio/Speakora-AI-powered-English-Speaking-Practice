import { readGrammarStatus } from "../../../../../../modules/admin/grammar/input";
import { setGrammarStatus } from "../../../../../../modules/admin/grammar/repository";
import { adminRequest, readJsonBody, requireUuid } from "../../../../../../modules/admin/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRequest(async (admin) => {
    const id = requireUuid((await params).id, "Không tìm thấy bài ngữ pháp.");
    return { item: await setGrammarStatus(admin.userId, id, readGrammarStatus(await readJsonBody(request))) };
  });
}

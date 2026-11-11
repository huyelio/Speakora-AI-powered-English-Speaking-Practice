import { adminRequest, readJsonBody, requireUuid } from "../../../../../modules/admin/http";
import { readUpdateQuestion } from "../../../../../modules/admin/questions/input";
import { getQuestion, updateQuestion } from "../../../../../modules/admin/questions/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export function GET(_request: Request, { params }: Context) {
  return adminRequest(async () => getQuestion(requireUuid((await params).id)));
}

export function PATCH(request: Request, { params }: Context) {
  return adminRequest(async (admin) => {
    const id = requireUuid((await params).id);
    return { question: await updateQuestion(admin.userId, id, readUpdateQuestion(await readJsonBody(request))) };
  });
}

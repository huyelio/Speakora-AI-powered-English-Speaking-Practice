import { adminRequest, readJsonBody } from "../../../../modules/admin/http";
import { readQuestionFilters } from "../../../../modules/admin/questions/filters";
import { readCreateQuestion } from "../../../../modules/admin/questions/input";
import { createQuestion, getQuestionReference, listQuestions } from "../../../../modules/admin/questions/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return adminRequest(async () => {
    const filters = readQuestionFilters(new URL(request.url).searchParams);
    return listQuestions(filters, await getQuestionReference());
  });
}

export function POST(request: Request) {
  return adminRequest(async (admin) => ({
    question: await createQuestion(admin.userId, readCreateQuestion(await readJsonBody(request))),
  }), 201);
}

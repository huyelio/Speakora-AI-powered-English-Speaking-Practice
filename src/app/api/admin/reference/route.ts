import { adminRequest } from "../../../../modules/admin/http";
import { getQuestionReference } from "../../../../modules/admin/questions/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  return adminRequest(() => getQuestionReference());
}

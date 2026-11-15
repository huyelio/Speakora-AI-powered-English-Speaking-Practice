import { readGrammarFilters } from "../../../../modules/admin/grammar/filters";
import { readCreateGrammar } from "../../../../modules/admin/grammar/input";
import { createGrammar, listGrammar } from "../../../../modules/admin/grammar/repository";
import { adminRequest, readJsonBody } from "../../../../modules/admin/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return adminRequest(() => listGrammar(readGrammarFilters(new URL(request.url).searchParams)));
}

export function POST(request: Request) {
  return adminRequest(async (admin) => ({ item: await createGrammar(admin.userId, readCreateGrammar(await readJsonBody(request))) }), 201);
}

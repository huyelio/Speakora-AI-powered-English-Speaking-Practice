import { adminRequest, readJsonBody } from "../../../../modules/admin/http";
import { readVocabularyFilters } from "../../../../modules/admin/vocabulary/filters";
import { readCreateWord } from "../../../../modules/admin/vocabulary/input";
import { createWord, listWords } from "../../../../modules/admin/vocabulary/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return adminRequest(() => listWords(readVocabularyFilters(new URL(request.url).searchParams)));
}

export function POST(request: Request) {
  return adminRequest(async (admin) => ({ word: await createWord(admin.userId, readCreateWord(await readJsonBody(request))) }), 201);
}

import { AdminError } from "../../../../../../modules/admin/errors";
import { adminRequest } from "../../../../../../modules/admin/http";
import { previewVocabularyImport, readVocabularyFile } from "../../../../../../modules/admin/vocabulary/import";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Validates and compares an uploaded JSONL with the bank. Writes nothing. */
export function POST(request: Request) {
  return adminRequest(async () => {
    const form = await request.formData().catch(() => {
      throw new AdminError("INVALID_INPUT", "Hãy chọn một tệp .jsonl.");
    });
    return (await previewVocabularyImport(await readVocabularyFile(form))).preview;
  });
}

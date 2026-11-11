import { AdminError } from "../../../../../modules/admin/errors";
import { adminRequest } from "../../../../../modules/admin/http";
import { commitVocabularyImport, readVocabularyFile } from "../../../../../modules/admin/vocabulary/import";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function POST(request: Request) {
  return adminRequest(async (admin) => {
    const form = await request.formData().catch(() => {
      throw new AdminError("INVALID_INPUT", "Hãy chọn một tệp .jsonl.");
    });
    const file = await readVocabularyFile(form);
    return commitVocabularyImport(admin.userId, file, String(form.get("fileHash") ?? ""), form.getAll("overwriteCodes").map(String));
  });
}

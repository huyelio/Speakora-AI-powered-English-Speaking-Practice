import { AdminError } from "../../../../../../modules/admin/errors";
import { adminRequest } from "../../../../../../modules/admin/http";
import { previewImport, readImportFile } from "../../../../../../modules/admin/questions/import";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Validates and compares an uploaded CSV with the bank. Writes nothing. */
export function POST(request: Request) {
  return adminRequest(async () => {
    const form = await request.formData().catch(() => {
      throw new AdminError("INVALID_INPUT", "Hãy chọn một tệp .csv.");
    });
    return (await previewImport(await readImportFile(form))).preview;
  });
}

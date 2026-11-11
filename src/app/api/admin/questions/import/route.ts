import { AdminError } from "../../../../../modules/admin/errors";
import { adminRequest } from "../../../../../modules/admin/http";
import { commitImport, readImportFile } from "../../../../../modules/admin/questions/import";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function POST(request: Request) {
  return adminRequest(async (admin) => {
    const form = await request.formData().catch(() => {
      throw new AdminError("INVALID_INPUT", "Hãy chọn một tệp .csv.");
    });
    const file = await readImportFile(form);
    const fileHash = String(form.get("fileHash") ?? "");
    const overwriteCodes = form.getAll("overwriteCodes").map(String);
    return commitImport(admin.userId, file, fileHash, overwriteCodes);
  });
}

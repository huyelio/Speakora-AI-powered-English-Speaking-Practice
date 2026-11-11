import "server-only";
import { NextResponse } from "next/server";
import { checkAdmin, type AdminPrincipal } from "./auth";
import { AdminError } from "./errors";
import { isUuid } from "./ids";

const noStore = { "Cache-Control": "no-store" };

function errorResponse(code: string, message: string, status: number, details?: unknown) {
  return NextResponse.json({ error: { code, message, ...(details === undefined ? {} : { details }) } }, { status, headers: noStore });
}

/** Every /api/admin route goes through this: 401 without a user, 403 without the ADMIN role. */
export async function adminRequest(work: (admin: AdminPrincipal) => Promise<unknown>, status = 200) {
  try {
    const check = await checkAdmin();
    if (check.kind === "anonymous") throw new AdminError("UNAUTHORIZED", "Bạn cần đăng nhập để tiếp tục.", 401);
    if (check.kind === "forbidden") throw new AdminError("FORBIDDEN", "Bạn không có quyền quản trị.", 403);
    return NextResponse.json(await work(check.admin), { status, headers: noStore });
  } catch (error) {
    if (error instanceof AdminError) return errorResponse(error.code, error.message, error.status, error.details);
    console.error("Admin request failed", error);
    return errorResponse("INTERNAL_ERROR", "Không thể xử lý yêu cầu. Hãy thử lại.", 500);
  }
}

export async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new AdminError("INVALID_INPUT", "Thông tin chưa hợp lệ.");
  return body as Record<string, unknown>;
}

export function requireUuid(value: unknown, notFound = "Không tìm thấy câu hỏi."): string {
  if (!isUuid(value)) throw new AdminError("NOT_FOUND", notFound, 404);
  return value.toLowerCase();
}

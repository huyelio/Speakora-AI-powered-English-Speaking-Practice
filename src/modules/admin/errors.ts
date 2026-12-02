export type AdminErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "INVALID_INPUT"
  | "NOT_FOUND"
  | "VERSION_CONFLICT"
  | "DUPLICATE_CODE"
  | "DUPLICATE_SLUG"
  | "INVALID_REFERENCE"
  | "FILE_TOO_LARGE"
  | "FILE_CHANGED"
  | "IMPORT_INVALID"
  | "NOT_RETRYABLE"
  | "CANNOT_LOCK_SELF"
  | "CANNOT_LOCK_ADMIN"
  | "ALREADY_LOCKED"
  | "NOT_LOCKED"
  | "IN_USE"
  | "NOT_PUBLISHABLE"
  | "CLUSTER_LIMIT"
  | "CLUSTER_IN_USE";

export class AdminError extends Error {
  constructor(
    readonly code: AdminErrorCode,
    message: string,
    readonly status = 400,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "AdminError";
  }
}

const rpcErrors: Partial<Record<AdminErrorCode, [string, number]>> = {
  INVALID_INPUT: ["Thông tin chưa hợp lệ.", 400],
  INVALID_REFERENCE: ["Loại câu hỏi hoặc chủ đề không thuộc chế độ luyện này.", 400],
  NOT_FOUND: ["Không tìm thấy câu hỏi.", 404],
  VERSION_CONFLICT: ["Câu hỏi vừa được người khác sửa. Hãy tải lại trang rồi sửa lại.", 409],
  DUPLICATE_CODE: ["Mã câu hỏi đã tồn tại.", 409],
  DUPLICATE_SLUG: ["Slug này đã có trong chế độ luyện đã chọn.", 409],
  CANNOT_LOCK_SELF: ["Bạn không thể tự khóa tài khoản của mình.", 409],
  CANNOT_LOCK_ADMIN: ["Không thể khóa quản trị viên. Hãy thu hồi quyền quản trị trước.", 409],
  ALREADY_LOCKED: ["Tài khoản này đã bị khóa.", 409],
  NOT_LOCKED: ["Tài khoản này đang không bị khóa.", 409],
  IN_USE: ["Nội dung đang được dùng nên không xóa được.", 409],
  NOT_PUBLISHABLE: ["Bộ đề cần một cụm Part 1 có ít nhất 2 câu, đúng 1 cue card và ít nhất 2 câu Part 3 chưa bị ẩn.", 409],
  CLUSTER_LIMIT: ["Cụm Part 1 này đã được dùng ở 3 bộ đề. Hãy chọn cụm khác hoặc tạo cụm mới.", 409],
  CLUSTER_IN_USE: ["Cụm Part 2+3 này đã thuộc một bộ đề khác.", 409],
};

/**
 * Admin RPCs raise a bare code as the message; anything else is an unexpected failure.
 * `messages` overrides the default text per code, e.g. NOT_FOUND for a topic rather than a question.
 */
export function fromRpcError(error: { message?: string } | null, fallback: string, messages: Partial<Record<AdminErrorCode, string>> = {}): Error {
  const code = error?.message?.trim() as AdminErrorCode | undefined;
  const known = code ? rpcErrors[code] : undefined;
  return known ? new AdminError(code!, messages[code!] ?? known[0], known[1]) : new Error(fallback);
}

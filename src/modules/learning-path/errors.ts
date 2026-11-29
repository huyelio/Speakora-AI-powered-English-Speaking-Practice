export type RoadmapErrorCode =
  | "UNAUTHENTICATED" | "INVALID_INPUT" | "INVALID_ACTIVITY_TYPE" | "NOT_FOUND" | "NO_CONTENT"
  | "SOURCE_UNAVAILABLE" | "ROADMAP_NOT_ACTIVE" | "CONFLICT_REVISION" | "REQUEST_CONFLICT" | "VOCAB_PRACTICE_REQUIRED" | "NO_PRACTICE_ITEMS";

const defaults: Record<RoadmapErrorCode, { status: number; message: string }> = {
  UNAUTHENTICATED: { status: 401, message: "Bạn cần đăng nhập để tiếp tục." },
  INVALID_INPUT: { status: 400, message: "Thông tin chưa hợp lệ." },
  INVALID_ACTIVITY_TYPE: { status: 400, message: "Hoạt động này không hỗ trợ thao tác đó." },
  NOT_FOUND: { status: 404, message: "Không tìm thấy nội dung lộ trình." },
  NO_CONTENT: { status: 409, message: "Chưa có đủ bài học cho mục tiêu và mức này." },
  SOURCE_UNAVAILABLE: { status: 409, message: "Bài luyện của bước này tạm thời không khả dụng." },
  ROADMAP_NOT_ACTIVE: { status: 409, message: "Lộ trình này không còn được sử dụng." },
  CONFLICT_REVISION: { status: 409, message: "Lộ trình vừa được cập nhật ở nơi khác. Hãy tải lại và thử lại." },
  REQUEST_CONFLICT: { status: 409, message: "Yêu cầu bị trùng với một yêu cầu khác. Hãy thử lại." },
  VOCAB_PRACTICE_REQUIRED: { status: 400, message: "Hãy luyện đúng hết các từ trước khi hoàn thành phần từ vựng." },
  NO_PRACTICE_ITEMS: { status: 409, message: "Các từ này chưa có trong kho luyện phát âm của chủ đề." },
};

export class RoadmapError extends Error {
  readonly status: number;
  constructor(readonly code: RoadmapErrorCode, message?: string) {
    super(message ?? defaults[code].message);
    this.status = defaults[code].status;
  }
}

const rpcCodes = Object.keys(defaults) as RoadmapErrorCode[];

/** RPCs raise the code as the exception message; anything else stays an internal error. */
export function fromRpcError(error: { message?: string } | null): RoadmapError | Error {
  const code = rpcCodes.find((candidate) => error?.message?.includes(candidate));
  return code ? new RoadmapError(code) : new Error("Learning path database request failed.");
}

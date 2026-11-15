/**
 * The guest cookie (Bảng 53): a random token, HttpOnly, sent automatically on same-origin requests. Only its SHA-256
 * is stored (`guest/session.ts`). No database access here, so routes and tests can use it freely.
 */
export const GUEST_COOKIE = "speakora_guest";
export const GUEST_SESSION_SECONDS = 24 * 60 * 60;
export const GUEST_EXPIRED_MESSAGE = "Phiên dùng thử đã hết hạn (24 giờ). Hãy bắt đầu lại hoặc tạo tài khoản.";
export const GUEST_LIMIT_MESSAGE = "Bạn đã dùng hết lượt thử hôm nay. Tạo tài khoản để luyện tiếp.";

export function guestCookieOptions(maxAge = GUEST_SESSION_SECONDS) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  };
}

/** The raw guest token from the request's cookie header, or "". */
export function readGuestToken(request: Request): string {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [name, ...value] = part.trim().split("=");
    if (name === GUEST_COOKIE) return decodeURIComponent(value.join("="));
  }
  return "";
}

/**
 * For a request that resolved to no principal: a guest cookie means the guest session ran out (UC-08 5b), so say
 * so instead of the generic "not found" or "sign in". Null when there is no guest cookie.
 */
export function expiredGuestResponse(request: Request): Response | null {
  return readGuestToken(request)
    ? Response.json({ error: GUEST_EXPIRED_MESSAGE, code: "GUEST_EXPIRED" }, { status: 401, headers: { "Cache-Control": "no-store" } })
    : null;
}

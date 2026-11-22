import type { NextRequest } from "next/server";
import { LOCALE_HEADER } from "./i18n/config";
import { updateAuthSession } from "./lib/supabase/auth-middleware";

export async function middleware(request: NextRequest) {
  // The admin area is always English. NextResponse.next({ request }) forwards this header to the page.
  const { pathname } = request.nextUrl;
  if (pathname === "/admin" || pathname.startsWith("/admin/")) request.headers.set(LOCALE_HEADER, "en");
  else request.headers.delete(LOCALE_HEADER);
  return updateAuthSession(request);
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/learning-path/:path*",
    "/explore/:path*",
    "/topics/:path*",
    "/practice/:path*",
    "/vocabulary-learning/:path*",
    "/vocabulary/:path*",
    "/grammar/:path*",
    "/pronunciation/:path*",
    "/speaking/:path*",
    "/ielts/:path*",
    "/history/:path*",
    "/profile/:path*",
    "/onboarding/:path*",
    "/admin/:path*",
  ],
};

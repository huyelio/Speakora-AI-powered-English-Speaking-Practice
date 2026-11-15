import type { NextRequest } from "next/server";
import { updateAuthSession } from "./src/lib/supabase/auth-middleware";

export async function middleware(request: NextRequest) {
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

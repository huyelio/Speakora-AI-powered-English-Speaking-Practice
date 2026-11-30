import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfiguration } from "./config";
import { fetchWithReadRetry } from "./read-fetch";
import { getVerifiedUser } from "./auth-user";

const protectedPaths = [
  "/dashboard",
  "/learning-path",
  "/explore",
  "/topics",
  "/practice",
  "/pronunciation",
  "/vocabulary-learning",
  "/vocabulary",
  "/speaking",
  "/ielts",
  "/history",
  "/profile",
  "/onboarding",
  // Sign-in only; the ADMIN role is checked by the /admin layout and every /api/admin route.
  "/admin",
] as const;

function requiresAuthentication(pathname: string) {
  return protectedPaths.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
}

export async function updateAuthSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, publishableKey } = getSupabaseConfiguration();
  const supabase = createServerClient(url, publishableKey, {
    global: { fetch: fetchWithReadRetry },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });
  // Runs before every page, even its loading skeleton, so it verifies the token locally.
  // getClaims still refreshes an expired session through setAll above.
  const { data } = await supabase.auth.getClaims();

  if (!data?.claims.sub && requiresAuthentication(request.nextUrl.pathname)) {
    const signInUrl = request.nextUrl.clone();
    signInUrl.pathname = "/auth/sign-in";
    signInUrl.search = "";
    signInUrl.searchParams.set("next", request.nextUrl.pathname);
    const redirectResponse = NextResponse.redirect(signInUrl);

    response.cookies.getAll().forEach((cookie) => redirectResponse.cookies.set(cookie));
    return redirectResponse;
  }

  return response;
}

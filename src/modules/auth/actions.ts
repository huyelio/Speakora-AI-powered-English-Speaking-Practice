"use server";

import { redirect } from "next/navigation";
import { isAccountLocked } from "../../lib/supabase/account-lock";
import { createAuthServerClient } from "../../lib/supabase/auth-server";
import { getApplicationUrl } from "../../lib/supabase/config";
import { safeReturnPath } from "./redirect";
import { authorizeSession } from "../practice/repository";
import { restoreLocale } from "../profile/locale";

const MAX_EMAIL_LENGTH = 320;
const MIN_PASSWORD_LENGTH = 8;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type AuthActionResult =
  | { status: "idle" }
  | { status: "error"; error: string }
  | { status: "confirmation-required"; email: string };

function authError(error: string): AuthActionResult {
  return { status: "error", error };
}

function readEmail(value: FormDataEntryValue | null): string | null {
  if (typeof value !== "string") return null;

  const email = value.trim();
  return email.length > 0 && email.length <= MAX_EMAIL_LENGTH && emailPattern.test(email)
    ? email
    : null;
}

function readPassword(value: FormDataEntryValue | null): string | null {
  return typeof value === "string" && value.length >= MIN_PASSWORD_LENGTH
    ? value
    : null;
}

function invalidEmail(): AuthActionResult {
  return authError("Vui lòng nhập email hợp lệ.");
}

function invalidPassword(): AuthActionResult {
  return authError("Mật khẩu phải có ít nhất 8 ký tự.");
}

export async function signIn(formData: FormData): Promise<AuthActionResult> {
  const email = readEmail(formData.get("email"));
  if (!email) return invalidEmail();

  const password = readPassword(formData.get("password"));
  if (!password) return invalidPassword();

  const supabase = await createAuthServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error?.code === "email_not_confirmed") {
    return authError("Email chưa được xác nhận. Vui lòng kiểm tra hộp thư của bạn.");
  }
  if (error) {
    return authError("Không thể đăng nhập. Vui lòng kiểm tra lại email và mật khẩu.");
  }
  if (data.user && (await isAccountLocked(data.user.id))) {
    await supabase.auth.signOut();
    return authError("Tài khoản của bạn đã bị khóa. Hãy liên hệ quản trị viên.");
  }

  if (formData.get("reauthenticate") === "true") {
    const pendingSessionId = formData.get("pendingSessionId");
    const userId = data.user?.id;
    if (typeof pendingSessionId !== "string" || !pendingSessionId || !userId) {
      return authError("Không thể xác minh quyền truy cập phiên luyện đang chờ gửi.");
    }
    try {
      const session = await authorizeSession(pendingSessionId, { kind: "user", userId });
      if (!session) {
        return authError("Tài khoản này không có quyền truy cập phiên luyện đang chờ gửi.");
      }
    } catch {
      return authError("Không thể xác minh quyền truy cập phiên luyện đang chờ gửi.");
    }
    return { status: "idle" };
  }

  if (data.user) await restoreLocale(data.user.id);
  redirect(safeReturnPath(formData.get("next")));
}

export async function signUp(formData: FormData): Promise<AuthActionResult> {
  const email = readEmail(formData.get("email"));
  if (!email) return invalidEmail();

  const password = readPassword(formData.get("password"));
  if (!password) return invalidPassword();

  const returnPath = safeReturnPath(formData.get("next"));
  let appUrl: string;
  try {
    appUrl = getApplicationUrl();
  } catch {
    return authError("Không thể tạo tài khoản. Vui lòng thử lại.");
  }

  const supabase = await createAuthServerClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${appUrl}/auth/callback?next=${encodeURIComponent(returnPath)}`,
    },
  });
  if (error) return authError("Không thể tạo tài khoản. Vui lòng thử lại.");
  if (!data.session) return { status: "confirmation-required", email };

  redirect(returnPath);
}

export async function signOut(formData: FormData): Promise<AuthActionResult> {
  const supabase = await createAuthServerClient();
  const { error } = await supabase.auth.signOut();
  if (error) return authError("Không thể đăng xuất. Vui lòng thử lại.");

  redirect(safeReturnPath(formData.get("next")));
}

export async function requestPasswordReset(
  formData: FormData,
): Promise<AuthActionResult> {
  const email = readEmail(formData.get("email"));
  if (!email) return invalidEmail();

  let appUrl: string;
  try {
    appUrl = getApplicationUrl();
  } catch {
    return authError("Không thể gửi email đặt lại mật khẩu. Vui lòng thử lại.");
  }

  const supabase = await createAuthServerClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${appUrl}/auth/callback?next=/auth/update-password`,
  });
  if (error) return authError("Không thể gửi email đặt lại mật khẩu. Vui lòng thử lại.");

  redirect(safeReturnPath("/auth/sign-in"));
}

export async function updatePassword(
  formData: FormData,
): Promise<AuthActionResult> {
  const password = readPassword(formData.get("password"));
  if (!password) return invalidPassword();

  const supabase = await createAuthServerClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return authError("Không thể cập nhật mật khẩu. Vui lòng thử lại.");

  redirect(safeReturnPath(formData.get("next")));
}

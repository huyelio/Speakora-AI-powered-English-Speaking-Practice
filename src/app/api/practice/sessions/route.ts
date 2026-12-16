import { NextResponse } from "next/server";
import { getRequestUser } from "../../../../lib/supabase/auth-server";
import {
  GUEST_COOKIE,
  GUEST_EXPIRED_MESSAGE,
  GUEST_LIMIT_MESSAGE,
  guestCookieOptions,
  readGuestToken,
} from "../../../../modules/guest/cookie";
import { createGuestSession, findActiveGuestSession } from "../../../../modules/guest/session";
import type { SessionPrincipal } from "../../../../modules/practice/auth";
import {
  DEFAULT_PRACTICE_QUESTION_COUNT,
  IELTS_PRACTICE_QUESTION_COUNT,
  isValidPracticeQuestionCount,
} from "../../../../modules/practice/constants";
import {
  createGeneralPracticeSession,
  createPracticeSession,
  GuestSessionError,
  InsufficientTopicQuestionsError,
  QuickCheckUnavailableError,
} from "../../../../modules/practice/repository";
import { IeltsTestSetUnavailableError } from "../../../../modules/questions/ielts-test-set-selection";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const noStore = { "Cache-Control": "no-store" };

type GeneralSessionBody = {
  sessionKind?: "QUICK_CHECK";
  mode?: "GENERAL";
  topicId: string;
  questionCount: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readQuestionCount(value: unknown): number {
  if (value === undefined || value === null) return DEFAULT_PRACTICE_QUESTION_COUNT;
  return typeof value === "number" ? value : Number.NaN;
}

function readGeneralBody(value: unknown): GeneralSessionBody | null {
  if (!isRecord(value)) return null;
  const hasGeneralMode = value.mode === undefined || value.mode === "GENERAL";
  if (!hasGeneralMode) return null;
  if (typeof value.topicId !== "string" || !UUID_PATTERN.test(value.topicId)) return null;

  const quickCheck = value.sessionKind === "QUICK_CHECK";
  if (value.sessionKind !== undefined && !quickCheck) return null;
  const questionCount = quickCheck && value.questionCount === undefined ? 3 : readQuestionCount(value.questionCount);
  if (quickCheck && questionCount !== 3) return null;
  if (!isValidPracticeQuestionCount(questionCount)) return null;

  return { mode: "GENERAL", topicId: value.topicId, questionCount, ...(quickCheck ? { sessionKind: "QUICK_CHECK" as const } : {}) };
}

/**
 * The owner of a new session: the signed-in user, else the guest session from the cookie. A guest without a valid
 * cookie (none, expired or purged) gets a new 24-hour guest session; `token` is then set as the cookie.
 */
async function sessionOwner(request: Request, signedIn?: { id: string } | null): Promise<{ owner: SessionPrincipal; token?: string }> {
  // React.cache() does not dedupe in a route handler, so a caller that already resolved the user passes it in.
  const user = signedIn === undefined ? await getRequestUser() : signedIn;
  if (user) return { owner: { kind: "user", userId: user.id } };
  const existing = await findActiveGuestSession(readGuestToken(request));
  if (existing) return { owner: { kind: "guest", guestSessionId: existing } };
  const created = await createGuestSession();
  return { owner: { kind: "guest", guestSessionId: created.id }, token: created.token };
}

function created(body: Record<string, unknown>, token?: string) {
  const response = NextResponse.json(body, { status: 201, headers: noStore });
  if (token) response.cookies.set(GUEST_COOKIE, token, guestCookieOptions());
  return response;
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json().catch(() => null);

    if (isRecord(body) && body.sessionKind !== undefined
      && (body.sessionKind !== "QUICK_CHECK" || (body.mode !== undefined && body.mode !== "GENERAL"))) {
      return NextResponse.json({ error: "Loại phiên luyện tập không hợp lệ." }, { status: 400 });
    }

    if (isRecord(body) && body.mode === "IELTS") {
      if (body.questionCount !== IELTS_PRACTICE_QUESTION_COUNT) {
        return NextResponse.json({ error: "Phiên IELTS phải có 5 câu hỏi." }, { status: 400 });
      }
      const { owner, token } = await sessionOwner(request);
      const result = await createPracticeSession(owner);
      return created({ ...result, mode: "IELTS", status: "IN_PROGRESS" }, token);
    }

    const generalBody = readGeneralBody(body);
    if (!generalBody) {
      return NextResponse.json({ error: "Thông tin chủ đề hoặc số câu hỏi chưa hợp lệ." }, { status: 400 });
    }

    // Guests may take the Quick Check (UC-08); topic practice needs an account.
    const user = await getRequestUser();
    if (generalBody.sessionKind !== "QUICK_CHECK" && !user) {
      return NextResponse.json({ error: "Bạn cần đăng nhập để tiếp tục." }, { status: 401 });
    }
    const { owner, token } = await sessionOwner(request, user);
    const result = generalBody.sessionKind === "QUICK_CHECK"
      ? await createGeneralPracticeSession(owner, generalBody.topicId, 3, "QUICK_CHECK")
      : await createGeneralPracticeSession(owner, generalBody.topicId, generalBody.questionCount);
    return created(
      { ...result, mode: "GENERAL", status: "IN_PROGRESS", ...(generalBody.sessionKind ? { sessionKind: generalBody.sessionKind } : {}) },
      token,
    );
  } catch (error) {
    if (error instanceof InsufficientTopicQuestionsError || error instanceof QuickCheckUnavailableError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof IeltsTestSetUnavailableError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    if (error instanceof GuestSessionError) {
      return error.code === "GUEST_LIMIT"
        ? NextResponse.json({ error: GUEST_LIMIT_MESSAGE, code: error.code }, { status: 429 })
        : NextResponse.json({ error: error.code === "GUEST_EXPIRED" ? GUEST_EXPIRED_MESSAGE : "Bạn cần đăng nhập để tiếp tục.", code: error.code }, { status: 401 });
    }
    console.error("Create session failed", error);
    return NextResponse.json({ error: "Không thể tạo phiên luyện tập." }, { status: 500 });
  }
}

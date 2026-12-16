import { NextResponse } from "next/server";
import { resolveSessionPrincipal } from "../../../../../../modules/practice/auth";
import { expiredGuestResponse } from "../../../../../../modules/guest/cookie";
import {
  authorizeSession,
  getAnswerReview,
  getAssessment,
  getGeneralResultExperience,
  getSessionStatus,
} from "../../../../../../modules/practice/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ sessionId: string }> },
) {
  try {
    const { sessionId } = await params;
    const principal = await resolveSessionPrincipal(request);
    if (!principal) {
      const expired = expiredGuestResponse(request);
      if (expired) return expired;
    }
    const session = principal ? await authorizeSession(sessionId, principal) : null;
    if (!session) {
      return NextResponse.json({ error: "Không tìm thấy phiên luyện tập." }, { status: 404 });
    }

    // The progress card and answer review need only the authorized session, so they load alongside the assessment.
    // A stored assessment always has the session's mode; without one they are discarded.
    const pending = Promise.all([
      session.mode === "GENERAL" && session.sessionKind !== "QUICK_CHECK" ? getGeneralResultExperience(session) : undefined,
      getAnswerReview(sessionId),
    ]);
    pending.catch(() => { /* Surfaced below when there is a result. */ });
    const result = session.sessionKind === "QUICK_CHECK"
      ? await getAssessment(sessionId, session.mode, "QUICK_CHECK")
      : await getAssessment(sessionId, session.mode);
    if (!result) {
      return NextResponse.json(
        { status: await getSessionStatus(sessionId) },
        { status: 202, headers: { "Cache-Control": "no-store" } },
      );
    }
    const [experience, answers] = await pending;
    return NextResponse.json(
      {
        sessionId,
        result,
        answers,
        ...(experience ? { experience } : {}),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Result failed", error);
    return NextResponse.json({ error: "Không thể tải kết quả." }, { status: 500 });
  }
}

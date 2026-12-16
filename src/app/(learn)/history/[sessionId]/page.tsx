import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import React from "react";
import { ResultView } from "../../../../components/practice/result-view";
import { getRequestUser } from "../../../../lib/supabase/auth-server";
import {
  authorizeSession,
  getAnswerReview,
  getAssessment,
  getGeneralResultExperience,
  getSessionStatus,
} from "../../../../modules/practice/repository";
import { getT } from "../../../../i18n/server";

export const dynamic = "force-dynamic";

export default async function HistoryDetailPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const t = await getT();
  const { sessionId } = await params;
  const user = await getRequestUser();
  if (!user)
    redirect(
      `/auth/sign-in?next=${encodeURIComponent(`/history/${sessionId}`)}`,
    );
  const session = await authorizeSession(sessionId, {
    kind: "user",
    userId: user.id,
  });
  if (!session) notFound();
  // The progress card and answer review need only the authorized session, so they load alongside the assessment.
  const pending = Promise.all([
    session.mode === "GENERAL" ? getGeneralResultExperience(session) : undefined,
    getAnswerReview(session.id),
  ]);
  pending.catch(() => { /* Surfaced below when there is a result. */ });
  const result = await getAssessment(session.id, session.mode, session.sessionKind);

  if (result) {
    const [experience, answers] = await pending;
    return (
      <div className="history-detail">
        <Link className="back-link" href="/history">
          {t("← Quay lại lịch sử")}
        </Link>
        <ResultView
          answers={answers}
          experience={experience}
          principalKind="user"
          result={result}
        />
      </div>
    );
  }

  const status = await getSessionStatus(session.id);
  return (
    <div className="history-detail">
      <Link className="back-link" href="/history">
        {t("← Quay lại lịch sử")}
      </Link>
      <section className="dashboard-card history-status-card">
        <p className="eyebrow">{session.mode === "IELTS" ? t("Phiên luyện thi IELTS") : t("Phiên luyện nói")}</p>
        <h1>
          {session.status === "FAILED"
            ? t("Phiên này cần được xử lý lại")
            : t("Kết quả vẫn đang được xử lý")}
        </h1>
        {/* <p>Đã chuyển đổi {status.completed}/{status.total} câu · Trạng thái đánh giá: {status.assessmentStatus === "COMPLETED" ? "Hoàn thành" : status.assessmentStatus === "FAILED" ? "Có lỗi" : "Đang xử lý"}</p> */}
        <Link className="primary" href={`/practice/${session.id}`}>
          {session.status === "FAILED"
            ? t("Mở phần thử lại")
            : t("Xem trạng thái phiên")}
        </Link>
      </section>
    </div>
  );
}

import { History, Info } from "lucide-react";
import Link from "next/link";
import { getT } from "../../i18n/server";
import type { QuestionDetail, QuestionReference } from "../../modules/admin/questions/repository";
import { formatTime } from "./dashboard-view";
import { QuestionForm } from "./question-form";
import { QuestionStatusControl } from "./question-status";

export async function QuestionDetailView({ question, usage, reference }: {
  question: QuestionDetail;
  usage: { sessionCount: number };
  reference: QuestionReference;
}) {
  const t = await getT();
  return (
    <>
      <div className="admin-head">
        <div>
          <h1 className="admin-code" style={{ fontSize: 22 }}>{question.code}</h1>
          <p>{t("Phiên bản {0} · cập nhật {1}", question.version, formatTime(question.updatedAt))}</p>
        </div>
        <Link className="admin-btn" data-variant="ghost" href={`/admin/audit?entityType=question&entityId=${question.id}`}><History aria-hidden />{t("Xem lịch sử thay đổi")}</Link>
      </div>
      <div className="admin-stack">
        <p className="admin-notice"><Info aria-hidden />
          <span>{t("Câu hỏi này đã được dùng trong {0} phiên. Các phiên đó giữ bản chụp nội dung lúc tạo phiên, nên sửa hoặc ẩn câu hỏi không làm thay đổi phiên cũ.", usage.sessionCount)}</span>
        </p>
        <section className="admin-stack" aria-labelledby="question-visibility">
          <h2 id="question-visibility">{t("Hiển thị")}</h2>
          <QuestionStatusControl id={question.id} code={question.code} status={question.status} />
        </section>
        <section className="admin-stack" aria-labelledby="question-content">
          <h2 id="question-content">{t("Nội dung")}</h2>
          <QuestionForm key={question.version} reference={reference} question={question} />
        </section>
      </div>
    </>
  );
}

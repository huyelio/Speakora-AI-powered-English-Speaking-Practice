import { QuestionForm } from "../../../../components/admin/question-form";
import { getT } from "../../../../i18n/server";
import { getQuestionReference } from "../../../../modules/admin/questions/repository";

export const dynamic = "force-dynamic";

export default async function NewQuestionPage() {
  const t = await getT();
  const reference = await getQuestionReference();
  return (
    <>
      <div className="admin-head">
        <div>
          <h1>{t("Thêm câu hỏi")}</h1>
          <p>{t("Câu hỏi mới mặc định ở trạng thái Nháp cho đến khi bạn chuyển sang Đang dùng.")}</p>
        </div>
      </div>
      <QuestionForm reference={reference} />
    </>
  );
}

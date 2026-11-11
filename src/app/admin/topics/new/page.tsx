import { TopicForm } from "../../../../components/admin/topic-form";
import { getT } from "../../../../i18n/server";
import { getQuestionReference } from "../../../../modules/admin/questions/repository";

export const dynamic = "force-dynamic";

export default async function NewTopicPage() {
  const t = await getT();
  const reference = await getQuestionReference();
  return (
    <>
      <div className="admin-head">
        <div>
          <h1>{t("Thêm chủ đề")}</h1>
          <p>{t("Chủ đề mới mặc định bị ẩn cho tới khi bạn bật hiển thị.")}</p>
        </div>
      </div>
      <TopicForm modes={reference.modes} />
    </>
  );
}

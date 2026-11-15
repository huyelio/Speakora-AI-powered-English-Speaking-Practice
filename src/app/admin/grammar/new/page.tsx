import { GrammarForm } from "../../../../components/admin/grammar-form";
import { getT } from "../../../../i18n/server";
import { listGeneralTopics } from "../../../../modules/admin/vocabulary/repository";

export const dynamic = "force-dynamic";

export default async function NewGrammarPage() {
  const t = await getT();
  const { topics } = await listGeneralTopics();
  return (
    <>
      <div className="admin-head">
        <div>
          <h1>{t("Thêm bài ngữ pháp")}</h1>
          <p>{t("Bài gọn trong khoảng một màn hình: phần giải thích, 1–4 mẫu câu có ví dụ, và các phần không bắt buộc.")}</p>
        </div>
      </div>
      <GrammarForm topics={topics} />
    </>
  );
}

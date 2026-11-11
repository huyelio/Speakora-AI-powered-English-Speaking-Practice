import { VocabularyForm } from "../../../../components/admin/vocabulary-form";
import { getT } from "../../../../i18n/server";
import { listGeneralTopics } from "../../../../modules/admin/vocabulary/repository";

export const dynamic = "force-dynamic";

export default async function NewWordPage() {
  const t = await getT();
  const { topics } = await listGeneralTopics();
  return (
    <>
      <div className="admin-head">
        <div>
          <h1>{t("Thêm từ")}</h1>
          <p>{t("Từ mới mặc định ở trạng thái Nháp cho đến khi bạn đưa vào sử dụng.")}</p>
        </div>
      </div>
      <VocabularyForm topics={topics} />
    </>
  );
}

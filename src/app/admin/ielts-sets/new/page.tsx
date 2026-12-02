import { IeltsSetForm } from "../../../../components/admin/ielts-set-form";
import { getT } from "../../../../i18n/server";
import { listIeltsClusters, listIeltsTopics } from "../../../../modules/admin/ielts-sets/repository";

export const dynamic = "force-dynamic";

export default async function NewIeltsSetPage() {
  const t = await getT();
  const [clusters, topics] = await Promise.all([listIeltsClusters(), listIeltsTopics()]);
  return (
    <>
      <div className="admin-head">
        <div>
          <h1>{t("Thêm bộ đề IELTS")}</h1>
          <p>{t("Một bộ đề gồm các cụm Part 1 theo chủ đề nhỏ và một cue card kèm câu hỏi Part 3. Câu hỏi mới ở trạng thái chờ duyệt cho tới khi bộ đề được xuất bản.")}</p>
        </div>
      </div>
      <IeltsSetForm clusters={clusters} topics={topics} />
    </>
  );
}

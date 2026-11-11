import { ImportPanel } from "../../../../components/admin/import-panel";
import { getT } from "../../../../i18n/server";

export const dynamic = "force-dynamic";

export default async function ImportQuestionsPage() {
  const t = await getT();
  return (
    <>
      <div className="admin-head">
        <div>
          <h1>{t("Nhập câu hỏi từ CSV")}</h1>
          <p style={{ maxWidth: 860 }}>
            {t("Cột bắt buộc: code, mode, type, topic, prompt. Cột tùy chọn: difficulty, status, bullets (ngăn cách bằng |), instruction, topic_name, group_code, prep_seconds, answer_seconds, replay_limit. Tệp được kiểm tra toàn bộ trước, chỉ ghi khi bạn xác nhận, và ghi tất cả hoặc không ghi gì.")}
          </p>
        </div>
      </div>
      <ImportPanel />
    </>
  );
}

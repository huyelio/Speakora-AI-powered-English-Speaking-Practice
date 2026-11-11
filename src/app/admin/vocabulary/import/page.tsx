import { ImportPanel } from "../../../../components/admin/import-panel";
import { getT } from "../../../../i18n/server";

export const dynamic = "force-dynamic";

export default async function ImportVocabularyPage() {
  const t = await getT();
  return (
    <>
      <div className="admin-head">
        <div>
          <h1>{t("Nhập từ vựng từ JSONL")}</h1>
          <p style={{ maxWidth: 860 }}>
            {t("Mỗi dòng là một đối tượng JSON với word, meaning_vi, example_sentence, level, topic_slug (hoặc topic_id), source và source_ref; tùy chọn definition_en, pronunciation_ipa, cefr_level, status. Từ được nhận diện theo source và source_ref. Tệp được kiểm tra toàn bộ trước, chỉ ghi khi bạn xác nhận, và ghi tất cả hoặc không ghi gì.")}
          </p>
        </div>
      </div>
      <ImportPanel kind="vocabulary" />
    </>
  );
}

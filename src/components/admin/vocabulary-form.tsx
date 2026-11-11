"use client";

import { TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useT } from "../../i18n/client";
import type { GeneralTopic, WordRow } from "../../modules/admin/vocabulary/repository";
import { difficultyLabels, statusLabels } from "./labels";
import { useToast } from "./toast";

type ApiError = { error?: { message?: string; details?: { fields?: Record<string, string> } } };

const cefrByLevel: Record<string, string[]> = { BEGINNER: ["A1", "A2"], INTERMEDIATE: ["B1", "B2"], ADVANCED: ["C1", "C2"] };

export function VocabularyForm({ topics, word, learners = 0 }: { topics: GeneralTopic[]; word?: WordRow; learners?: number }) {
  const t = useT();
  const router = useRouter();
  const notify = useToast();
  const editing = Boolean(word);
  const [topicId, setTopicId] = useState(word?.topicId ?? "");
  const [text, setText] = useState(word?.word ?? "");
  const [ipa, setIpa] = useState(word?.pronunciationIpa ?? "");
  const [meaningVi, setMeaningVi] = useState(word?.meaningVi ?? "");
  const [definitionEn, setDefinitionEn] = useState(word?.definitionEn ?? "");
  const [example, setExample] = useState(word?.exampleSentence ?? "");
  const [level, setLevel] = useState(word?.level ?? "BEGINNER");
  const [cefr, setCefr] = useState(word?.cefrLevel ?? "");
  const [status, setStatus] = useState("DRAFT");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const textChanged = editing && text.trim() !== word!.word && learners > 0;

  function changeLevel(next: string) {
    setLevel(next);
    if (cefr && !cefrByLevel[next]?.includes(cefr)) setCefr("");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFields({});
    const body = {
      topicId, word: text, pronunciationIpa: ipa, meaningVi, definitionEn, exampleSentence: example, level, cefrLevel: cefr || null,
      ...(editing ? { expectedUpdatedAt: word!.updatedAt } : { status }),
    };
    try {
      const response = await fetch(editing ? `/api/admin/vocabulary/${word!.id}` : "/api/admin/vocabulary", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await response.json().catch(() => ({}))) as ApiError & { word?: WordRow };
      if (!response.ok || !payload.word) {
        setFields(payload.error?.details?.fields ?? {});
        notify("error", t.dynamic(payload.error?.message) ?? t("Không thể lưu từ vựng. Hãy thử lại."));
        return;
      }
      notify("success", editing ? t("Đã lưu từ “{0}”.", payload.word.word) : t("Đã thêm từ “{0}”.", payload.word.word));
      router.push(`/admin/vocabulary/${payload.word.id}`);
      router.refresh();
    } catch {
      notify("error", t("Không thể lưu từ vựng. Hãy thử lại."));
    } finally {
      setSaving(false);
    }
  }

  const fieldError = (key: string) => fields[key] ? <span className="admin-field-error">{t.dynamic(fields[key])}</span> : null;

  return (
    <form className="admin-form admin-card" onSubmit={submit}>
      <div className="admin-form-grid">
        <label>{t("Từ")}
          <input type="text" value={text} onChange={(event) => setText(event.target.value)} required maxLength={80} />
          {fieldError("word")}
        </label>
        <label>{t("Phiên âm IPA (không bắt buộc)")}
          <input type="text" value={ipa} onChange={(event) => setIpa(event.target.value)} maxLength={80} placeholder="/ˈpɑːs.pɔːt/" />
          {fieldError("pronunciationIpa")}
        </label>
        <label>{t("Chủ đề")}
          <select value={topicId} onChange={(event) => setTopicId(event.target.value)} required>
            <option value="">{t("Chọn chủ đề")}</option>
            {topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.name}{topic.isActive ? "" : ` (${t("đã ẩn")})`}</option>)}
          </select>
          {fieldError("topicId")}
        </label>
      </div>
      {textChanged ? (
        <p className="admin-notice" data-tone="warning"><TriangleAlert aria-hidden />
          <span>{t("{0} người học đã có lịch sử với từ này; sửa chữ của từ sẽ gắn lịch sử đó vào nội dung mới.", learners)}</span>
        </p>
      ) : null}
      <div className="admin-form-grid">
        <label>{t("Nghĩa tiếng Việt")}
          <input type="text" value={meaningVi} onChange={(event) => setMeaningVi(event.target.value)} required maxLength={300} />
          {fieldError("meaningVi")}
        </label>
        <label>{t("Định nghĩa tiếng Anh (không bắt buộc)")}
          <input type="text" value={definitionEn} onChange={(event) => setDefinitionEn(event.target.value)} maxLength={500} />
          {fieldError("definitionEn")}
        </label>
      </div>
      <label>{t("Câu ví dụ")}
        <textarea value={example} onChange={(event) => setExample(event.target.value)} required maxLength={500} />
        {fieldError("exampleSentence")}
      </label>
      <div className="admin-form-grid">
        <label>{t("Trình độ")}
          <select value={level} onChange={(event) => changeLevel(event.target.value)}>
            {Object.entries(difficultyLabels).map(([value, label]) => <option key={value} value={value}>{t.dynamic(label)}</option>)}
          </select>
          {fieldError("level")}
        </label>
        <label>{t("Nhãn CEFR")}
          <select value={cefr} onChange={(event) => setCefr(event.target.value)}>
            <option value="">{t("Không gắn")}</option>
            {(cefrByLevel[level] ?? []).map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
          {fieldError("cefrLevel")}
        </label>
        {editing ? null : (
          <label>{t("Trạng thái")}
            <select value={status} onChange={(event) => setStatus(event.target.value)}>
              {["DRAFT", "ACTIVE"].map((value) => <option key={value} value={value}>{t.dynamic(statusLabels[value])}</option>)}
            </select>
          </label>
        )}
      </div>
      <div className="admin-row">
        <button className="admin-btn" type="submit" disabled={saving}>{saving ? t("Đang lưu...") : editing ? t("Lưu thay đổi") : t("Thêm từ")}</button>
      </div>
    </form>
  );
}

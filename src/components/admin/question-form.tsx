"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { useT } from "../../i18n/client";
import { ITEM_TYPES, QUESTION_STATUSES } from "../../modules/admin/questions/input";
import type { QuestionDetail, QuestionReference } from "../../modules/admin/questions/repository";
import { difficultyLabels, itemTypeLabels, statusLabels } from "./labels";
import { useToast } from "./toast";

type Item = { itemType: string; content: string };
type ApiError = { error?: { code?: string; message?: string; details?: { fields?: Record<string, string> } } };

export function QuestionForm({ reference, question }: { reference: QuestionReference; question?: QuestionDetail }) {
  const t = useT();
  const router = useRouter();
  const notify = useToast();
  const editing = Boolean(question);
  const [modeId, setModeId] = useState(question?.modeId ?? reference.modes[0]?.id ?? "");
  const [code, setCode] = useState(question?.code ?? "");
  const [questionTypeId, setQuestionTypeId] = useState(question?.questionTypeId ?? "");
  const [topicId, setTopicId] = useState(question?.topicId ?? "");
  const [promptText, setPromptText] = useState(question?.promptText ?? "");
  const [instructionText, setInstructionText] = useState(question?.instructionText ?? "");
  const [difficulty, setDifficulty] = useState(question?.difficulty ?? "INTERMEDIATE");
  const [status, setStatus] = useState("DRAFT");
  const [prepSeconds, setPrepSeconds] = useState(question?.prepSeconds?.toString() ?? "");
  const [answerSeconds, setAnswerSeconds] = useState(question?.answerSeconds?.toString() ?? "");
  const [replayLimit, setReplayLimit] = useState(question?.replayLimit?.toString() ?? "");
  const [items, setItems] = useState<Item[]>(question?.promptItems.map(({ itemType, content }) => ({ itemType, content })) ?? []);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const types = useMemo(() => reference.questionTypes.filter((type) => type.modeId === modeId), [reference, modeId]);
  const topics = useMemo(() => reference.topics.filter((topic) => topic.modeId === modeId), [reference, modeId]);

  function changeMode(next: string) {
    setModeId(next);
    setQuestionTypeId("");
    setTopicId("");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setFields({});
    const body = {
      questionTypeId, topicId: topicId || null, promptText, instructionText, difficulty,
      prepSeconds: prepSeconds === "" ? null : Number(prepSeconds),
      answerSeconds: answerSeconds === "" ? null : Number(answerSeconds),
      replayLimit: replayLimit === "" ? null : Number(replayLimit),
      promptItems: items,
      ...(editing ? { expectedVersion: question!.version } : { modeId, code, status }),
    };
    try {
      const response = await fetch(editing ? `/api/admin/questions/${question!.id}` : "/api/admin/questions", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await response.json().catch(() => ({}))) as ApiError & { question?: QuestionDetail };
      if (!response.ok || !payload.question) {
        setFields(payload.error?.details?.fields ?? {});
        const message = t.dynamic(payload.error?.message) ?? t("Không thể lưu câu hỏi. Hãy thử lại.");
        setError(message);
        notify("error", message);
        return;
      }
      notify("success", editing ? t("Đã lưu câu hỏi {0} (phiên bản {1}).", payload.question.code, payload.question.version) : t("Đã tạo câu hỏi {0}.", payload.question.code));
      router.push(`/admin/questions/${payload.question.id}`);
      router.refresh();
    } catch {
      setError(t("Không thể lưu câu hỏi. Hãy thử lại."));
      notify("error", t("Không thể lưu câu hỏi. Hãy thử lại."));
    } finally {
      setSaving(false);
    }
  }

  const fieldError = (name: string) => fields[name] ? <span className="admin-field-error">{t.dynamic(fields[name])}</span> : null;

  return (
    <form className="admin-form admin-card" onSubmit={submit}>
      {error ? <p className="admin-notice" data-tone="error" role="alert">{error}</p> : null}

      <div className="admin-form-grid">
        <label>{t("Chế độ")}
          <select value={modeId} onChange={(event) => changeMode(event.target.value)} disabled={editing}>
            {reference.modes.map((mode) => <option key={mode.id} value={mode.id}>{mode.code}</option>)}
          </select>
          {fieldError("modeId")}
        </label>
        <label>{t("Mã")}
          <input type="text" className="admin-code" value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} disabled={editing} required placeholder="IELTS_WORK_1" />
          {fieldError("code")}
        </label>
        {editing ? null : (
          <label>{t("Trạng thái")}
            <select value={status} onChange={(event) => setStatus(event.target.value)}>
              {QUESTION_STATUSES.map((value) => <option key={value} value={value}>{t.dynamic(statusLabels[value])}</option>)}
            </select>
          </label>
        )}
      </div>

      <div className="admin-form-grid">
        <label>{t("Loại câu hỏi")}
          <select value={questionTypeId} onChange={(event) => setQuestionTypeId(event.target.value)} required>
            <option value="">{t("Chọn loại")}</option>
            {types.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
          </select>
          {fieldError("questionTypeId")}
        </label>
        <label>{t("Chủ đề")}
          <select value={topicId} onChange={(event) => setTopicId(event.target.value)}>
            <option value="">{t("Không có")}</option>
            {topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.name}{topic.isActive ? "" : ` (${t("đã ẩn")})`}</option>)}
          </select>
          {fieldError("topicId")}
        </label>
        <label>{t("Độ khó")}
          <select value={difficulty} onChange={(event) => setDifficulty(event.target.value)}>
            {Object.entries(difficultyLabels).map(([value, label]) => <option key={value} value={value}>{t.dynamic(label)}</option>)}
          </select>
          {fieldError("difficulty")}
        </label>
      </div>

      <label>{t("Nội dung câu hỏi")}
        <textarea value={promptText} onChange={(event) => setPromptText(event.target.value)} required maxLength={2000} />
        {fieldError("promptText")}
      </label>
      <label>{t("Hướng dẫn (không bắt buộc)")}
        <input type="text" value={instructionText} onChange={(event) => setInstructionText(event.target.value)} placeholder="You should say:" />
      </label>

      <div className="admin-form-grid">
        <label>{t("Thời gian chuẩn bị (giây)")}
          <input type="number" min={0} max={3600} value={prepSeconds} onChange={(event) => setPrepSeconds(event.target.value)} placeholder={t("Theo loại câu hỏi")} />
          {fieldError("prepSeconds")}
        </label>
        <label>{t("Thời gian trả lời (giây)")}
          <input type="number" min={0} max={3600} value={answerSeconds} onChange={(event) => setAnswerSeconds(event.target.value)} placeholder={t("Theo loại câu hỏi")} />
          {fieldError("answerSeconds")}
        </label>
        <label>{t("Số lần nghe lại")}
          <input type="number" min={0} max={3600} value={replayLimit} onChange={(event) => setReplayLimit(event.target.value)} placeholder={t("Theo loại câu hỏi")} />
          {fieldError("replayLimit")}
        </label>
      </div>

      <fieldset className="admin-card">
        <legend>{t("Gợi ý (cue card, ý chính)")}</legend>
        {items.map((item, index) => (
          <div className="admin-row" key={index} style={{ marginBottom: 8 }}>
            <select aria-label={t("Loại gợi ý")} value={item.itemType} onChange={(event) => setItems(items.map((current, at) => at === index ? { ...current, itemType: event.target.value } : current))}>
              {ITEM_TYPES.map((type) => <option key={type} value={type}>{t.dynamic(itemTypeLabels[type])}</option>)}
            </select>
            <input type="text" aria-label={t("Nội dung gợi ý")} style={{ flex: 1 }} maxLength={300} value={item.content} onChange={(event) => setItems(items.map((current, at) => at === index ? { ...current, content: event.target.value } : current))} />
            <button type="button" className="admin-btn" data-variant="ghost" onClick={() => setItems(items.filter((_, at) => at !== index))}>{t("Xóa")}</button>
          </div>
        ))}
        {fieldError("promptItems")}
        {items.length < 10 ? (
          <button type="button" className="admin-btn" data-variant="ghost" onClick={() => setItems([...items, { itemType: items.at(-1)?.itemType ?? "BULLET", content: "" }])}>{t("Thêm gợi ý")}</button>
        ) : null}
      </fieldset>

      <div className="admin-row">
        <button className="admin-btn" type="submit" disabled={saving}>{saving ? t("Đang lưu...") : editing ? t("Lưu thay đổi") : t("Tạo câu hỏi")}</button>
        {editing ? <span className="admin-muted">{t("Lưu sẽ tăng phiên bản lên {0}.", question!.version + 1)}</span> : null}
      </div>
    </form>
  );
}

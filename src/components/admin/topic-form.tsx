"use client";

import { TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useT } from "../../i18n/client";
import type { ModeRef } from "../../modules/admin/questions/repository";
import type { TopicRow } from "../../modules/admin/topics-input";
import { difficultyLabels } from "./labels";
import { useToast } from "./toast";

type ApiError = { error?: { message?: string; details?: { fields?: Record<string, string> } } };

/** Slug and mode are fixed after creation: URLs, CSV imports and icons use them. */
export function TopicForm({ modes, topic }: { modes: ModeRef[]; topic?: TopicRow }) {
  const t = useT();
  const router = useRouter();
  const notify = useToast();
  const editing = Boolean(topic);
  const [modeId, setModeId] = useState(topic?.modeId ?? modes.find((mode) => mode.code === "GENERAL")?.id ?? modes[0]?.id ?? "");
  const [slug, setSlug] = useState(topic?.slug ?? "");
  const [name, setName] = useState(topic?.name ?? "");
  const [description, setDescription] = useState(topic?.description ?? "");
  const [difficulty, setDifficulty] = useState(topic?.difficulty ?? "");
  const [isActive, setIsActive] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const renamed = editing && name.trim() !== topic!.name && topic!.sessions > 0;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFields({});
    try {
      const response = await fetch(editing ? `/api/admin/topics/${topic!.id}` : "/api/admin/topics", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description, difficulty: difficulty || null, ...(editing ? {} : { modeId, slug, isActive }) }),
      });
      const payload = (await response.json().catch(() => ({}))) as ApiError & { id?: string };
      if (!response.ok || !payload.id) {
        setFields(payload.error?.details?.fields ?? {});
        notify("error", t.dynamic(payload.error?.message) ?? t("Không thể lưu chủ đề. Hãy thử lại."));
        return;
      }
      notify("success", editing ? t("Đã lưu chủ đề {0}.", name.trim()) : t("Đã tạo chủ đề {0}.", name.trim()));
      router.push(`/admin/topics/${payload.id}`);
      router.refresh();
    } catch {
      notify("error", t("Không thể lưu chủ đề. Hãy thử lại."));
    } finally {
      setSaving(false);
    }
  }

  const fieldError = (key: string) => fields[key] ? <span className="admin-field-error">{t.dynamic(fields[key])}</span> : null;

  return (
    <form className="admin-form admin-card" onSubmit={submit}>
      <div className="admin-form-grid">
        <label>{t("Chế độ")}
          <select value={modeId} onChange={(event) => setModeId(event.target.value)} disabled={editing}>
            {modes.map((mode) => <option key={mode.id} value={mode.id}>{mode.code}</option>)}
          </select>
          {fieldError("modeId")}
        </label>
        <label>{t("Slug")}
          <input type="text" className="admin-code" value={slug} onChange={(event) => setSlug(event.target.value.toLowerCase())} disabled={editing} required placeholder="daily-routine" />
          {fieldError("slug")}
        </label>
        <label>{t("Độ khó")}
          <select value={difficulty} onChange={(event) => setDifficulty(event.target.value)}>
            <option value="">{t("Không đặt")}</option>
            {Object.entries(difficultyLabels).map(([value, label]) => <option key={value} value={value}>{t.dynamic(label)}</option>)}
          </select>
        </label>
      </div>
      <label>{t("Tên chủ đề")}
        <input type="text" value={name} onChange={(event) => setName(event.target.value)} required maxLength={120} />
        {fieldError("name")}
      </label>
      {renamed ? (
        <p className="admin-notice" data-tone="warning"><TriangleAlert aria-hidden />
          <span>{t("{0} phiên cũ sẽ hiển thị tên mới trong lịch sử của người học.", topic!.sessions)}</span>
        </p>
      ) : null}
      <label>{t("Mô tả (không bắt buộc)")}
        <textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={1000} />
        {fieldError("description")}
      </label>
      {editing ? null : (
        <label className="admin-row" style={{ display: "flex", fontWeight: 500 }}>
          <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} />
          {t("Hiển thị ngay cho người học (nên để ẩn cho tới khi chủ đề có đủ câu hỏi hoặc từ vựng)")}
        </label>
      )}
      <div className="admin-row">
        <button className="admin-btn" type="submit" disabled={saving}>{saving ? t("Đang lưu...") : editing ? t("Lưu thay đổi") : t("Tạo chủ đề")}</button>
        {editing ? <span className="admin-muted">{t("Slug và chế độ không đổi được sau khi tạo.")}</span> : null}
      </div>
    </form>
  );
}

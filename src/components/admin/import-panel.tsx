"use client";

import { CircleCheck, FileSpreadsheet, Info, TriangleAlert, Upload } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useT } from "../../i18n/client";
import type { ImportPreview, ImportRowKind } from "../../modules/admin/questions/preview";
import { importKindLabels, importKindTones, statusLabels } from "./labels";
import { EmptyState } from "./states";
import { Badge } from "./status-badge";
import { useToast } from "./toast";

type Result = { inserted: number; updated: number; skipped: number; topics_created: number };

async function readError(response: Response) {
  const payload = await response.json().catch(() => ({}));
  return payload?.error?.message as string | undefined;
}

/** Presentational: the preview summary and row table. Error rows are highlighted with their reasons. */
export function ImportPreviewTable({ preview, overwrite, onToggle, onSelectAll, showUnchanged, onShowUnchanged }: {
  preview: ImportPreview;
  overwrite: Set<string>;
  onToggle: (code: string, checked: boolean) => void;
  onSelectAll: (codes: string[]) => void;
  showUnchanged: boolean;
  onShowUnchanged: (show: boolean) => void;
}) {
  const t = useT();
  const changedCodes = preview.rows.filter((row) => row.kind === "changed").map((row) => row.code!);
  const rows = preview.rows.filter((row) => showUnchanged || row.kind !== "unchanged");

  return (
    <div className="admin-stack">
      <div className="admin-kpis" style={{ marginBottom: 0 }}>
        {(Object.keys(importKindLabels) as ImportRowKind[]).map((kind) => (
          <div key={kind} className="admin-card admin-kpi">
            <span className="admin-kpi-label"><Badge tone={importKindTones[kind]} label={importKindLabels[kind]} /></span>
            <span className="admin-kpi-value">{preview.summary[kind]}</span>
          </div>
        ))}
      </div>

      {preview.batchErrors.map((message) => <p key={message} className="admin-notice" data-tone="error"><TriangleAlert aria-hidden /><span>{message}</span></p>)}
      {preview.summary.error > 0 ? (
        <p className="admin-notice" data-tone="error"><TriangleAlert aria-hidden />
          <span>{t("{0} dòng có lỗi (tô đỏ bên dưới). Hãy sửa trong tệp rồi xem trước lại. Chưa có gì được ghi.", preview.summary.error)}</span>
        </p>
      ) : null}
      {preview.thinTopics.length ? (
        <p className="admin-notice" data-tone="warning"><Info aria-hidden />
          <span>{t("Sau khi nhập, các chủ đề General sau vẫn có ít hơn 5 câu đang dùng nên chưa tạo được phiên luyện:")} {preview.thinTopics.map((topic) => `${topic.topic} (${topic.count})`).join(", ")}</span>
        </p>
      ) : null}

      <div className="admin-row" style={{ justifyContent: "space-between" }}>
        <label className="admin-row" style={{ display: "flex", fontWeight: 500 }}>
          <input type="checkbox" checked={showUnchanged} onChange={(event) => onShowUnchanged(event.target.checked)} />
          {t("Hiện cả dòng không đổi")}
        </label>
        {changedCodes.length ? (
          <div className="admin-row">
            <span className="admin-muted">{t("Đã chọn ghi đè {0}/{1} dòng thay đổi", changedCodes.filter((code) => overwrite.has(code)).length, changedCodes.length)}</span>
            <button type="button" className="admin-btn" data-variant="ghost" data-size="sm" onClick={() => onSelectAll(changedCodes)}>{t("Chọn ghi đè tất cả")}</button>
            <button type="button" className="admin-btn" data-variant="ghost" data-size="sm" onClick={() => onSelectAll([])}>{t("Bỏ chọn")}</button>
          </div>
        ) : null}
      </div>

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th className="num">{t("Dòng")}</th>
              <th>{t("Mã")}</th>
              <th>{t("Kết quả")}</th>
              <th>{t("Chi tiết")}</th>
              <th>{t("Ghi đè")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={`${row.row}-${row.code}`} data-kind={row.kind}>
                <td className="num top">{row.row}</td>
                <td className="admin-code top">{row.code ?? "—"}</td>
                <td className="top"><Badge tone={importKindTones[row.kind]} label={importKindLabels[row.kind]} /></td>
                <td className="top">
                  {row.errors.length ? <ul className="admin-errors">{row.errors.map((message) => <li key={message}>{message}</li>)}</ul> : null}
                  {row.kind === "new" || row.kind === "unchanged" ? <div className="admin-clip">{row.prompt}</div> : null}
                  {row.diff.length ? (
                    <table className="admin-diff">
                      <tbody>
                        {row.diff.map((change) => (
                          <tr key={change.field}>
                            <td className="admin-code admin-muted">{change.field}</td>
                            <td><del>{change.before || "—"}</del></td>
                            <td><ins>{change.after || "—"}</ins></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : null}
                  {row.currentStatus && row.kind === "changed" ? (
                    <div className="admin-muted">{t("Trạng thái giữ nguyên: {0}", t.dynamic(statusLabels[row.currentStatus] ?? row.currentStatus))}</div>
                  ) : null}
                </td>
                <td className="top">
                  {row.kind === "changed" ? (
                    <input type="checkbox" aria-label={t("Ghi đè {0}", row.code!)} checked={overwrite.has(row.code!)} onChange={(event) => onToggle(row.code!, event.target.checked)} />
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export type ImportKind = "questions" | "vocabulary";

function importConfig(kind: ImportKind, t: ReturnType<typeof useT>) {
  return kind === "questions" ? {
    previewUrl: "/api/admin/questions/import/preview",
    commitUrl: "/api/admin/questions/import",
    accept: ".csv,text/csv",
    fileLabel: t("Tệp CSV (tối đa 1 MB)"),
    emptyHint: t("Mỗi dòng sẽ được kiểm tra và so sánh với ngân hàng câu hỏi trước khi ghi. Dòng lỗi được tô đỏ kèm lý do."),
    doneHref: "/admin/questions",
    doneLabel: t("Xem ngân hàng câu hỏi"),
    commitLabel: (created: number, overwritten: number) => t("Nhập {0} câu mới và ghi đè {1} câu", created, overwritten),
  } : {
    previewUrl: "/api/admin/vocabulary/import/preview",
    commitUrl: "/api/admin/vocabulary/import",
    accept: ".jsonl,.ndjson,application/x-ndjson",
    fileLabel: t("Tệp JSONL (tối đa 2 MB)"),
    emptyHint: t("Mỗi dòng JSON sẽ được kiểm tra và so sánh với kho từ vựng trước khi ghi. Dòng lỗi được tô đỏ kèm lý do."),
    doneHref: "/admin/vocabulary",
    doneLabel: t("Xem kho từ vựng"),
    commitLabel: (created: number, overwritten: number) => t("Nhập {0} từ mới và ghi đè {1} từ", created, overwritten),
  };
}

/** Upload → preview → tick overwrites → commit. Shared by the question CSV and vocabulary JSONL imports. */
export function ImportPanel({ kind = "questions" }: { kind?: ImportKind }) {
  const t = useT();
  const config = importConfig(kind, t);
  const notify = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [overwrite, setOverwrite] = useState<Set<string>>(new Set());
  const [showUnchanged, setShowUnchanged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  async function runPreview(event: FormEvent) {
    event.preventDefault();
    if (!file) return;
    setBusy(true);
    setResult(null);
    setPreview(null);
    setOverwrite(new Set());
    try {
      const form = new FormData();
      form.set("file", file);
      const response = await fetch(config.previewUrl, { method: "POST", body: form });
      if (!response.ok) return notify("error", t.dynamic(await readError(response)) ?? t("Không thể đọc tệp. Hãy thử lại."));
      setPreview(await response.json());
    } catch {
      notify("error", t("Không thể đọc tệp. Hãy thử lại."));
    } finally {
      setBusy(false);
    }
  }

  async function commit() {
    if (!file || !preview) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("fileHash", preview.fileHash);
      for (const code of overwrite) form.append("overwriteCodes", code);
      const response = await fetch(config.commitUrl, { method: "POST", body: form });
      if (!response.ok) return notify("error", t.dynamic(await readError(response)) ?? t("Không thể nhập tệp. Hãy thử lại."));
      const done = (await response.json()) as Result;
      setResult(done);
      setPreview(null);
      notify("success", t("Đã nhập: {0} câu mới, {1} câu ghi đè, {2} câu bỏ qua, {3} chủ đề mới.", done.inserted, done.updated, done.skipped, done.topics_created));
    } catch {
      notify("error", t("Không thể nhập tệp. Hãy thử lại."));
    } finally {
      setBusy(false);
    }
  }

  const blocked = !preview || preview.summary.error > 0 || preview.batchErrors.length > 0;
  const writes = (preview?.summary.new ?? 0) + overwrite.size;

  return (
    <div className="admin-stack">
      <form className="admin-card admin-row" onSubmit={runPreview} style={{ alignItems: "flex-end" }}>
        <label style={{ flex: 1 }}>{config.fileLabel}
          <input type="file" accept={config.accept} onChange={(event) => { setFile(event.target.files?.[0] ?? null); setPreview(null); setResult(null); }} />
        </label>
        <button className="admin-btn" type="submit" disabled={!file || busy}><Upload aria-hidden />{busy && !preview ? t("Đang kiểm tra...") : t("Xem trước")}</button>
      </form>

      {result ? (
        <div className="admin-card">
          <EmptyState icon={<CircleCheck />} title={t("Đã nhập xong")}
            hint={t("Đã nhập: {0} câu mới, {1} câu ghi đè, {2} câu bỏ qua, {3} chủ đề mới.", result.inserted, result.updated, result.skipped, result.topics_created)}>
            <Link className="admin-btn" href={config.doneHref}>{config.doneLabel}</Link>
          </EmptyState>
        </div>
      ) : null}

      {!preview && !result ? (
        <div className="admin-card">
          <EmptyState icon={<FileSpreadsheet />} title={t("Chọn một tệp để xem trước")} hint={config.emptyHint} />
        </div>
      ) : null}

      {preview ? (
        <>
          <ImportPreviewTable preview={preview} overwrite={overwrite} showUnchanged={showUnchanged} onShowUnchanged={setShowUnchanged}
            onSelectAll={(codes) => setOverwrite(new Set(codes))}
            onToggle={(code, checked) => {
              const next = new Set(overwrite);
              if (checked) next.add(code);
              else next.delete(code);
              setOverwrite(next);
            }} />
          <div className="admin-card admin-row" style={{ justifyContent: "space-between" }}>
            <span className="admin-muted">{t("Câu đã có mà không chọn ghi đè sẽ được bỏ qua. Chủ đề đã có giữ nguyên tên và trạng thái.")}</span>
            <button type="button" className="admin-btn" onClick={commit} disabled={blocked || writes === 0 || busy}>
              {busy ? t("Đang nhập...") : config.commitLabel(preview.summary.new, overwrite.size)}
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}

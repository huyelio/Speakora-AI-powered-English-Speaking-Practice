import { ScrollText, SearchX } from "lucide-react";
import Link from "next/link";
import { getT } from "../../i18n/server";
import { msg } from "../../i18n/translate";
import type { AuditEntry } from "../../modules/admin/audit";
import type { AuditFilters } from "../../modules/admin/audit-filters";
import { formatTime } from "./dashboard-view";
import type { Tone } from "./labels";
import { EmptyState } from "./states";
import { Badge } from "./status-badge";

const actionLabels: Record<string, string> = {
  QUESTION_CREATE: msg("Tạo câu hỏi"),
  QUESTION_UPDATE: msg("Sửa câu hỏi"),
  QUESTION_STATUS: msg("Đổi trạng thái câu hỏi"),
  QUESTION_IMPORT: msg("Nhập CSV"),
  ROLE_GRANT: msg("Cấp quyền quản trị"),
  ROLE_REVOKE: msg("Thu hồi quyền quản trị"),
  JOBS_RETRY: msg("Chạy lại job"),
  TOPIC_CREATE: msg("Tạo chủ đề"),
  TOPIC_UPDATE: msg("Sửa chủ đề"),
  TOPIC_VISIBILITY: msg("Ẩn/hiện chủ đề"),
  VOCAB_CREATE: msg("Thêm từ"),
  VOCAB_UPDATE: msg("Sửa từ"),
  VOCAB_STATUS: msg("Đổi trạng thái từ"),
  VOCAB_IMPORT: msg("Nhập JSONL"),
  USER_LOCK: msg("Khóa tài khoản"),
  USER_UNLOCK: msg("Mở khóa"),
  IELTS_SET_CREATE: msg("Tạo bộ đề IELTS"),
  IELTS_SET_UPDATE: msg("Sửa bộ đề IELTS"),
  IELTS_SET_STATUS: msg("Đổi trạng thái bộ đề IELTS"),
  IELTS_SET_DELETE: msg("Xóa bộ đề IELTS"),
};

const actionTones: Record<string, Tone> = {
  QUESTION_CREATE: "success",
  QUESTION_UPDATE: "info",
  QUESTION_STATUS: "warning",
  QUESTION_IMPORT: "info",
  ROLE_GRANT: "success",
  ROLE_REVOKE: "danger",
  JOBS_RETRY: "info",
  TOPIC_CREATE: "success",
  TOPIC_UPDATE: "info",
  TOPIC_VISIBILITY: "warning",
  VOCAB_CREATE: "success",
  VOCAB_UPDATE: "info",
  VOCAB_STATUS: "warning",
  VOCAB_IMPORT: "info",
  USER_LOCK: "danger",
  USER_UNLOCK: "success",
  IELTS_SET_CREATE: "success",
  IELTS_SET_UPDATE: "info",
  IELTS_SET_STATUS: "warning",
  IELTS_SET_DELETE: "danger",
};

const entityLinks: Record<string, string> = { question: "/admin/questions/", topic: "/admin/topics/", vocabulary_item: "/admin/vocabulary/", user: "/admin/learners/", ielts_test_set: "/admin/ielts-sets/" };

function entityLabel(entry: AuditEntry): string {
  const state = (entry.after ?? entry.before ?? {}) as Record<string, unknown>;
  const label = state.code ?? state.name ?? state.word ?? entry.metadata.code ?? entry.metadata.name ?? entry.metadata.word ?? entry.metadata.slug;
  return label ? String(label) : `${entry.entityType} ${entry.entityId?.slice(0, 8) ?? ""}`.trim();
}

type AuditResult = { items: AuditEntry[]; total: number; page: number; pageSize: number };

function pageHref(basePath: string, filters: AuditFilters, page: number) {
  const params = new URLSearchParams();
  for (const key of ["action", "entityType", "entityId", "actor", "from", "to"] as const) {
    const value = filters[key];
    if (value) params.set(key, value);
  }
  params.set("page", String(page));
  return `${basePath}?${params}`;
}

function Json({ value }: { value: unknown }) {
  return value === null || value === undefined ? <span className="admin-muted">—</span> : <pre>{JSON.stringify(value, null, 2)}</pre>;
}

export async function AuditView({ result, filters, invalidFilters = false, basePath = "/admin/audit" }: {
  result: AuditResult;
  filters: AuditFilters;
  invalidFilters?: boolean;
  basePath?: string;
}) {
  const t = await getT();
  const lastPage = Math.max(1, Math.ceil(result.total / result.pageSize));
  const filtered = Boolean(filters.action || filters.entityType || filters.entityId || filters.actor || filters.from || filters.to);

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>{t("Nhật ký thao tác")}</h1>
          <p>{filters.entityId ? t("Đang xem lịch sử của đối tượng {0}.", filters.entityId) : t("Mọi thay đổi của quản trị viên, kèm dữ liệu trước và sau. Không thể sửa hay xóa.")}</p>
        </div>
      </div>
      {invalidFilters ? <p className="admin-notice" data-tone="warning" style={{ marginBottom: 16 }}>{t("Bộ lọc chưa hợp lệ nên đã được bỏ qua.")}</p> : null}

      <form className="admin-toolbar" method="get" action={basePath}>
        <label>{t("Thao tác")}
          <select name="action" defaultValue={filters.action ?? ""}>
            <option value="">{t("Tất cả")}</option>
            {Object.entries(actionLabels).map(([value, label]) => <option key={value} value={value}>{t.dynamic(label)}</option>)}
          </select>
        </label>
        <label>{t("Từ ngày")}<input type="date" name="from" defaultValue={filters.from ?? ""} /></label>
        <label>{t("Đến ngày")}<input type="date" name="to" defaultValue={filters.to ?? ""} /></label>
        {filters.entityType ? <input type="hidden" name="entityType" value={filters.entityType} /> : null}
        {filters.entityId ? <input type="hidden" name="entityId" value={filters.entityId} /> : null}
        <button className="admin-btn" type="submit">{t("Lọc")}</button>
        {filtered ? <Link className="admin-btn" data-variant="ghost" href={basePath}>{t("Xóa bộ lọc")}</Link> : null}
      </form>

      {result.items.length ? (
        <>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t("Thời điểm")}</th>
                  <th>{t("Người thực hiện")}</th>
                  <th>{t("Thao tác")}</th>
                  <th>{t("Đối tượng")}</th>
                  <th>{t("Dữ liệu trước / sau")}</th>
                </tr>
              </thead>
              <tbody>
                {result.items.map((entry) => (
                  <tr key={entry.id}>
                    <td className="top" style={{ whiteSpace: "nowrap" }}>{formatTime(entry.createdAt)}</td>
                    <td className="top">{entry.actorId ? entry.actorName ?? <span className="admin-code">{entry.actorId.slice(0, 8)}</span> : <span className="admin-muted">{t("Dòng lệnh (CLI)")}</span>}</td>
                    <td className="top"><Badge tone={actionTones[entry.action] ?? "muted"} label={actionLabels[entry.action] ?? entry.action} /></td>
                    <td className="top">
                      {entityLinks[entry.entityType] && entry.entityId
                        ? <Link className="admin-code" prefetch={false} href={`${entityLinks[entry.entityType]}${entry.entityId}`}>{entityLabel(entry)}</Link>
                        : <span className="admin-code">{entityLabel(entry)}</span>}
                    </td>
                    <td className="top">
                      <details>
                        <summary>{t("Xem")}</summary>
                        <div className="admin-form-grid" style={{ marginTop: 8 }}>
                          <div><strong>{t("Trước")}</strong><Json value={entry.before} /></div>
                          <div><strong>{t("Sau")}</strong><Json value={entry.after} /></div>
                        </div>
                        {Object.keys(entry.metadata).length ? <><strong>{t("Thông tin thêm")}</strong><Json value={entry.metadata} /></> : null}
                      </details>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="admin-pager">
            <span>{t("{0} thao tác", result.total)}</span>
            <div className="admin-row">
              {result.page > 1 ? <Link className="admin-btn" data-variant="ghost" data-size="sm" href={pageHref(basePath, filters, result.page - 1)}>{t("Trang trước")}</Link> : null}
              <span>{t("Trang {0}/{1}", result.page, lastPage)}</span>
              {result.page < lastPage ? <Link className="admin-btn" data-variant="ghost" data-size="sm" href={pageHref(basePath, filters, result.page + 1)}>{t("Trang sau")}</Link> : null}
            </div>
          </div>
        </>
      ) : (
        <div className="admin-card">
          {filtered ? (
            <EmptyState icon={<SearchX />} title={t("Không có thao tác nào khớp bộ lọc")} hint={t("Thử nới khoảng ngày hoặc chọn “Tất cả” thao tác.")}>
              <Link className="admin-btn" data-variant="ghost" href={basePath}>{t("Xóa bộ lọc")}</Link>
            </EmptyState>
          ) : (
            <EmptyState icon={<ScrollText />} title={t("Chưa có thao tác nào")} hint={t("Mỗi lần thêm, sửa, ẩn câu hỏi hoặc nhập CSV sẽ được ghi lại ở đây.")} />
          )}
        </div>
      )}
    </>
  );
}

import { CircleCheck, Search, SearchX } from "lucide-react";
import Link from "next/link";
import { getT } from "../../i18n/server";
import { msg } from "../../i18n/translate";
import type { JobRow } from "../../modules/admin/jobs";
import { JOB_STATUSES, JOB_TYPES, jobFiltersQuery, type JobFilters } from "../../modules/admin/jobs-filters";
import { formatTime } from "./dashboard-view";
import { JobRowMenu } from "./job-row-menu";
import { jobTypeLabels, type Tone } from "./labels";
import { EmptyState } from "./states";
import { Badge } from "./status-badge";

export const jobStatusLabels: Record<string, string> = {
  QUEUED: msg("Đang chờ"),
  RUNNING: msg("Đang chạy"),
  SUCCEEDED: msg("Thành công"),
  FAILED: msg("Lỗi"),
};

const jobStatusTones: Record<string, Tone> = { QUEUED: "warning", RUNNING: "info", SUCCEEDED: "success", FAILED: "danger" };

const sessionStatusLabels: Record<string, string> = {
  IN_PROGRESS: msg("Đang làm"),
  PROCESSING: msg("Đang xử lý"),
  COMPLETED: msg("Hoàn tất"),
  FAILED: msg("Lỗi"),
};

type JobsResult = { items: JobRow[]; total: number; page: number; pageSize: number };

export async function JobsView({ result, filters, invalidFilters = false, basePath = "/admin/jobs" }: {
  result: JobsResult;
  filters: JobFilters;
  invalidFilters?: boolean;
  basePath?: string;
}) {
  const t = await getT();
  const lastPage = Math.max(1, Math.ceil(result.total / result.pageSize));
  const first = result.total ? (result.page - 1) * result.pageSize + 1 : 0;
  const last = Math.min(result.total, result.page * result.pageSize);
  const narrowed = Boolean(filters.type || filters.from || filters.to || filters.q || filters.status !== "FAILED");
  // A session is retried as a whole; count its failed jobs on this page for the confirmation text.
  const failedPerSession = new Map<string, number>();
  for (const job of result.items) if (job.status === "FAILED") failedPerSession.set(job.sessionId, (failedPerSession.get(job.sessionId) ?? 0) + 1);

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>{t("Job xử lý")}</h1>
          <p>{t("Job chuyển giọng nói và chấm điểm của các phiên luyện nói. Thử lại sẽ chạy lại mọi job lỗi của cả phiên.")}</p>
        </div>
      </div>
      {invalidFilters ? <p className="admin-notice" data-tone="warning" style={{ marginBottom: 16 }}>{t("Bộ lọc chưa hợp lệ nên đã được bỏ qua.")}</p> : null}

      <form className="admin-toolbar" method="get" action={basePath} role="search">
        <label className="admin-search">{t("Tìm kiếm")}
          <input type="search" name="q" defaultValue={filters.q ?? ""} placeholder={t("Nội dung lỗi hoặc mã phiên")} />
          <Search aria-hidden />
        </label>
        <label>{t("Trạng thái")}
          <select name="status" defaultValue={filters.status ?? "ALL"}>
            <option value="ALL">{t("Tất cả")}</option>
            {JOB_STATUSES.map((status) => <option key={status} value={status}>{t.dynamic(jobStatusLabels[status])}</option>)}
          </select>
        </label>
        <label>{t("Loại")}
          <select name="type" defaultValue={filters.type ?? ""}>
            <option value="">{t("Tất cả")}</option>
            {JOB_TYPES.map((type) => <option key={type} value={type}>{t.dynamic(jobTypeLabels[type])}</option>)}
          </select>
        </label>
        <label>{t("Từ ngày")}<input type="date" name="from" defaultValue={filters.from ?? ""} /></label>
        <label>{t("Đến ngày")}<input type="date" name="to" defaultValue={filters.to ?? ""} /></label>
        <button className="admin-btn" type="submit">{t("Lọc")}</button>
        {narrowed ? <Link className="admin-btn" data-variant="ghost" href={basePath}>{t("Xóa bộ lọc")}</Link> : null}
      </form>

      {result.items.length ? (
        <>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t("Cập nhật")}</th>
                  <th>{t("Loại")}</th>
                  <th>{t("Trạng thái")}</th>
                  <th>{t("Lỗi")}</th>
                  <th className="num">{t("Lần thử")}</th>
                  <th>{t("Phiên")}</th>
                  <th>{t("Người học")}</th>
                  <th className="actions"><span className="admin-muted">{t("Thao tác")}</span></th>
                </tr>
              </thead>
              <tbody>
                {result.items.map((job) => (
                  <tr key={job.id}>
                    <td className="nowrap">{formatTime(job.updatedAt)}</td>
                    <td><Badge tone="muted" label={jobTypeLabels[job.jobType] ?? job.jobType} /></td>
                    <td><Badge tone={jobStatusTones[job.status] ?? "muted"} label={jobStatusLabels[job.status] ?? job.status} /></td>
                    <td><div className="admin-clip" style={{ maxWidth: 360 }}>{job.errorMessage ?? <span className="admin-muted">—</span>}</div></td>
                    <td className="num">{job.attempts}/{job.maxAttempts}</td>
                    <td className="nowrap">
                      <span className="admin-code">{job.sessionId.slice(0, 8)}</span> <span className="admin-muted">{job.sessionMode}</span>
                      <div className="admin-muted" style={{ fontSize: 12 }}>{t.dynamic(sessionStatusLabels[job.sessionStatus] ?? job.sessionStatus)}</div>
                    </td>
                    <td>{job.isGuest ? <span className="admin-muted">{t("Khách")}</span> : job.ownerEmail ?? "—"}</td>
                    <td className="actions">
                      <JobRowMenu sessionId={job.sessionId} retryable={job.status === "FAILED" && job.sessionStatus === "FAILED"} failedJobs={failedPerSession.get(job.sessionId) ?? 1} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="admin-pager">
            <span>{t("Hiển thị {0}–{1} trên {2}", first, last, result.total)}</span>
            <div className="admin-row">
              {result.page > 1 ? <Link className="admin-btn" data-variant="ghost" data-size="sm" href={`${basePath}?${jobFiltersQuery(filters, result.page - 1)}`}>{t("Trang trước")}</Link> : null}
              <span>{t("Trang {0}/{1}", result.page, lastPage)}</span>
              {result.page < lastPage ? <Link className="admin-btn" data-variant="ghost" data-size="sm" href={`${basePath}?${jobFiltersQuery(filters, result.page + 1)}`}>{t("Trang sau")}</Link> : null}
            </div>
          </div>
        </>
      ) : (
        <div className="admin-card">
          {narrowed ? (
            <EmptyState icon={<SearchX />} title={t("Không có job nào khớp bộ lọc")} hint={t("Thử chọn trạng thái “Tất cả” hoặc nới khoảng ngày.")}>
              <Link className="admin-btn" data-variant="ghost" href={basePath}>{t("Xóa bộ lọc")}</Link>
            </EmptyState>
          ) : (
            <EmptyState icon={<CircleCheck />} title={t("Không có job lỗi")} hint={t("Các job chuyển giọng nói và chấm điểm đều chạy ổn.")}>
              <Link className="admin-btn" data-variant="ghost" href={`${basePath}?status=ALL`}>{t("Xem mọi job")}</Link>
            </EmptyState>
          )}
        </div>
      )}
    </>
  );
}

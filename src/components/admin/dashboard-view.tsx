import { ArrowDown, ArrowUp, CircleCheck, Minus } from "lucide-react";
import Link from "next/link";
import { getT } from "../../i18n/server";
import { msg } from "../../i18n/translate";
import { compareWithYesterday, SESSION_KINDS, STAT_WINDOWS, type DashboardStats, type FailedJob, type SessionKind } from "../../modules/admin/stats-map";
import { jobTypeLabels } from "./labels";
import { EmptyState } from "./states";
import { Badge } from "./status-badge";

const kindLabels: Record<SessionKind, string> = {
  PRACTICE: msg("Luyện nói"),
  PRONUNCIATION: msg("Phát âm"),
  VOCABULARY: msg("Từ vựng"),
  CONVERSATION: msg("Hội thoại AI"),
};

export function shortDay(day: string) {
  const [, month, date] = day.split("-");
  return `${date}/${month}`;
}

export function formatTime(iso: string) {
  return new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export async function DashboardView({ stats, failedJobs, days, basePath = "/admin" }: {
  stats: DashboardStats;
  failedJobs: FailedJob[];
  days: number;
  basePath?: string;
}) {
  const t = await getT();
  const today = compareWithYesterday(stats.perDay);
  const max = Math.max(1, ...stats.perDay.map((day) => day.total));
  const totals = Object.fromEntries(SESSION_KINDS.map((kind) => [kind, stats.perDay.reduce((sum, day) => sum + day[kind], 0)])) as Record<SessionKind, number>;
  const sessionTotal = stats.perDay.reduce((sum, day) => sum + day.total, 0);
  const middle = stats.perDay[Math.floor(stats.perDay.length / 2)];
  const trend = today.change === null ? "flat" : today.change > 0 ? "up" : today.change < 0 ? "down" : "flat";
  const TrendIcon = trend === "up" ? ArrowUp : trend === "down" ? ArrowDown : Minus;

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>{t("Tổng quan")}</h1>
          <p>{t("Số liệu tính theo giờ Việt Nam. Phiên IELTS của khách cũng được đếm.")}</p>
        </div>
        <nav className="admin-segment" aria-label={t("Khoảng thời gian")}>
          {STAT_WINDOWS.map((window) => window === days
            ? <span key={window} aria-current="true">{t("{0} ngày", window)}</span>
            : <Link key={window} href={`${basePath}?days=${window}`}>{t("{0} ngày", window)}</Link>)}
        </nav>
      </div>

      <section className="admin-kpis" aria-label={t("Chỉ số chính")}>
        <div className="admin-card admin-kpi">
          <span className="admin-kpi-label">{t("Phiên luyện hôm nay")}</span>
          <span className="admin-kpi-value">{today.today}</span>
          <span className="admin-kpi-note">
            <span className="admin-delta" data-trend={trend}>
              <TrendIcon aria-hidden />{today.change === null ? "—" : `${today.change > 0 ? "+" : ""}${today.change}%`}
            </span>
            {t("so với hôm qua ({0})", today.yesterday)}
          </span>
        </div>
        <div className="admin-card admin-kpi">
          <span className="admin-kpi-label">{t("Người học")}</span>
          <span className="admin-kpi-value">{stats.learnersTotal}</span>
          <span className="admin-kpi-note">{t("+{0} người mới trong {1} ngày", stats.learnersNew, stats.days)}</span>
        </div>
        <div className="admin-card admin-kpi">
          <span className="admin-kpi-label">{t("Người học hoạt động")}</span>
          <span className="admin-kpi-value">{stats.activeLearners}</span>
          <span className="admin-kpi-note">{t("Có ít nhất một phiên trong {0} ngày", stats.days)}</span>
        </div>
        <div className="admin-card admin-kpi">
          <span className="admin-kpi-label">{t("Job lỗi")}</span>
          <span className="admin-kpi-value">{stats.failedJobsWindow}</span>
          <span className="admin-kpi-note">{t("Trong {0} ngày · tổng {1}", stats.days, stats.failedJobsTotal)}</span>
        </div>
      </section>

      <div className="admin-dash-grid">
        <section className="admin-card" aria-labelledby="sessions-chart-title">
          <div className="admin-card-head">
            <h2 id="sessions-chart-title">{t("Số phiên luyện mỗi ngày")}</h2>
            <span>{t("{0} phiên trong {1} ngày", sessionTotal, stats.days)}</span>
          </div>
          <div className="admin-chart" role="img" aria-label={t("Số phiên luyện mỗi ngày")}>
            {stats.perDay.map((day) => (
              <div key={day.day} className="admin-chart-col" tabIndex={0} aria-label={`${shortDay(day.day)}: ${t("{0} phiên", day.total)}`}>
                <div className="admin-chart-bar" style={{ height: `${(day.total / max) * 100}%` }} />
                <span className="admin-chart-tip" role="tooltip">
                  <strong>{shortDay(day.day)} · {t("{0} phiên", day.total)}</strong>
                  {SESSION_KINDS.filter((kind) => day[kind] > 0).map((kind) => <span key={kind}>{t.dynamic(kindLabels[kind])}: {day[kind]}<br /></span>)}
                </span>
              </div>
            ))}
          </div>
          <div className="admin-chart-axis">
            <span>{stats.perDay[0] ? shortDay(stats.perDay[0].day) : ""}</span>
            <span>{middle ? shortDay(middle.day) : ""}</span>
            <span>{t("Hôm nay")}</span>
          </div>
          <div className="admin-breakdown">
            {SESSION_KINDS.map((kind) => <span key={kind}>{t.dynamic(kindLabels[kind])} <b>{totals[kind]}</b></span>)}
            <span className="admin-muted">{t("Cao nhất {0} phiên/ngày", max)}</span>
          </div>
        </section>

        <section className="admin-card" aria-labelledby="failed-jobs-title">
          <div className="admin-card-head">
            <h2 id="failed-jobs-title">{t("Job lỗi gần nhất")}</h2>
            <Link href="/admin/jobs">{t("Xem tất cả")}</Link>
          </div>
          {failedJobs.length ? (
            <ul className="admin-jobs">
              {failedJobs.map((job) => (
                <li key={job.id}>
                  <div className="admin-row">
                    <Badge tone="danger" label={jobTypeLabels[job.jobType] ?? job.jobType} />
                    <span className="admin-muted">{formatTime(job.failedAt)}</span>
                  </div>
                  <p className="admin-job-error">{job.errorMessage || t("Không có thông báo lỗi.")}</p>
                  <span className="admin-muted admin-code">{t("Phiên {0} · {1} lần thử", job.sessionId.slice(0, 8), job.attempts)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={<CircleCheck />} title={t("Không có job lỗi")} hint={t("Các job chuyển giọng nói và chấm điểm đều chạy ổn.")} />
          )}
        </section>
      </div>
    </>
  );
}

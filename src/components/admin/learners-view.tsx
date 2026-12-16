import { History, Search, SearchX, Users } from "lucide-react";
import Link from "next/link";
import { getT } from "../../i18n/server";
import { msg } from "../../i18n/translate";
import type { LearnerDetail, LearnerRow } from "../../modules/admin/learners";
import { learnerFiltersQuery, type LearnerFilters } from "../../modules/admin/learners-filters";
import { formatTime } from "./dashboard-view";
import { difficultyLabels } from "./labels";
import { LearnerLockControl, LearnerRowMenu } from "./learner-actions";
import { EmptyState } from "./states";
import { Badge } from "./status-badge";

const kindLabels: Record<string, string> = {
  PRACTICE: msg("Luyện nói"),
  PRONUNCIATION: msg("Phát âm"),
  VOCABULARY: msg("Từ vựng"),
  CONVERSATION: msg("Hội thoại AI"),
};

const sessionStatusLabels: Record<string, string> = {
  IN_PROGRESS: msg("Đang làm"),
  PROCESSING: msg("Đang xử lý"),
  COMPLETED: msg("Hoàn tất"),
  FAILED: msg("Lỗi"),
};

type LearnersResult = { items: LearnerRow[]; total: number; page: number; pageSize: number };
type LockEvent = { id: string; action: "USER_LOCK" | "USER_UNLOCK"; actorId: string | null; reason: string | null; createdAt: string };

function name(row: { displayName: string | null; email: string | null; id: string }) {
  return row.displayName || row.email || row.id.slice(0, 8);
}

export async function LearnersView({ result, filters, currentAdminId, invalidFilters = false, basePath = "/admin/learners" }: {
  result: LearnersResult;
  filters: LearnerFilters;
  currentAdminId: string;
  invalidFilters?: boolean;
  basePath?: string;
}) {
  const t = await getT();
  const lastPage = Math.max(1, Math.ceil(result.total / result.pageSize));
  const first = result.total ? (result.page - 1) * result.pageSize + 1 : 0;
  const last = Math.min(result.total, result.page * result.pageSize);
  const filtered = Boolean(filters.q || filters.status);

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>{t("Người học")}</h1>
          <p>{t("{0} tài khoản. Khóa tài khoản sẽ chặn đăng nhập và mọi yêu cầu mới ngay lập tức.", result.total)}</p>
        </div>
      </div>
      {invalidFilters ? <p className="admin-notice" data-tone="warning" style={{ marginBottom: 16 }}>{t("Bộ lọc chưa hợp lệ nên đã được bỏ qua.")}</p> : null}

      <form className="admin-toolbar" method="get" action={basePath} role="search">
        <label className="admin-search">{t("Tìm kiếm")}
          <input type="search" name="q" defaultValue={filters.q ?? ""} placeholder={t("Email hoặc tên hiển thị")} />
          <Search aria-hidden />
        </label>
        <label>{t("Trạng thái")}
          <select name="status" defaultValue={filters.status ?? ""}>
            <option value="">{t("Tất cả")}</option>
            <option value="LOCKED">{t("Bị khóa")}</option>
            <option value="ADMIN">{t("Quản trị viên")}</option>
          </select>
        </label>
        <button className="admin-btn" type="submit">{t("Lọc")}</button>
        {filtered ? <Link className="admin-btn" data-variant="ghost" href={basePath}>{t("Xóa bộ lọc")}</Link> : null}
      </form>

      {result.items.length ? (
        <>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t("Người học")}</th>
                  <th>{t("Tham gia")}</th>
                  <th>{t("Hoạt động gần nhất")}</th>
                  <th className="num">XP</th>
                  <th>{t("Trạng thái")}</th>
                  <th className="actions"><span className="admin-muted">{t("Thao tác")}</span></th>
                </tr>
              </thead>
              <tbody>
                {result.items.map((learner) => (
                  <tr key={learner.id}>
                    <td>
                      <Link prefetch={false} href={`/admin/learners/${learner.id}`}>{learner.email ?? learner.id.slice(0, 8)}</Link>
                      <div className="admin-muted" style={{ fontSize: 12.5 }}>{learner.displayName ?? t("Chưa đặt tên")}</div>
                    </td>
                    <td className="nowrap">{formatTime(learner.createdAt)}</td>
                    <td className="nowrap">{learner.lastActiveAt ? formatTime(learner.lastActiveAt) : <span className="admin-muted">{t("Chưa luyện")}</span>}</td>
                    <td className="num">{learner.xp}</td>
                    <td>
                      <div className="admin-row" style={{ gap: 6 }}>
                        {learner.lockedAt ? <Badge tone="danger" label={msg("Bị khóa")} /> : <Badge tone="success" label={msg("Hoạt động")} />}
                        {learner.isAdmin ? <Badge tone="info" label={msg("Quản trị viên")} /> : null}
                        {learner.onboarded ? null : <Badge tone="muted" label={msg("Chưa onboarding")} />}
                      </div>
                    </td>
                    <td className="actions">
                      <LearnerRowMenu id={learner.id} label={name(learner)} locked={Boolean(learner.lockedAt)} canLock={!learner.isAdmin && learner.id !== currentAdminId} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="admin-pager">
            <span>{t("Hiển thị {0}–{1} trên {2}", first, last, result.total)}</span>
            <div className="admin-row">
              {result.page > 1 ? <Link className="admin-btn" data-variant="ghost" data-size="sm" href={`${basePath}?${learnerFiltersQuery(filters, result.page - 1)}`}>{t("Trang trước")}</Link> : null}
              <span>{t("Trang {0}/{1}", result.page, lastPage)}</span>
              {result.page < lastPage ? <Link className="admin-btn" data-variant="ghost" data-size="sm" href={`${basePath}?${learnerFiltersQuery(filters, result.page + 1)}`}>{t("Trang sau")}</Link> : null}
            </div>
          </div>
        </>
      ) : (
        <div className="admin-card">
          {filtered ? (
            <EmptyState icon={<SearchX />} title={t("Không có người học nào khớp bộ lọc")} hint={t("Thử tìm theo một phần email hoặc chọn trạng thái “Tất cả”.")}>
              <Link className="admin-btn" data-variant="ghost" href={basePath}>{t("Xóa bộ lọc")}</Link>
            </EmptyState>
          ) : (
            <EmptyState icon={<Users />} title={t("Chưa có người học nào")} hint={t("Tài khoản sẽ xuất hiện ở đây sau khi người học đăng ký.")} />
          )}
        </div>
      )}
    </>
  );
}

export async function LearnerDetailView({ learner, lockHistory, currentAdminId }: { learner: LearnerDetail; lockHistory: LockEvent[]; currentAdminId: string }) {
  const t = await getT();
  const sessionTotal = Object.values(learner.sessions).reduce((sum, count) => sum + count, 0);
  return (
    <>
      <div className="admin-head">
        <div>
          <h1>{learner.displayName ?? learner.email ?? learner.id.slice(0, 8)}</h1>
          <p>{learner.email} · {t("tham gia {0}", formatTime(learner.createdAt))}{learner.lastSignInAt ? ` · ${t("đăng nhập gần nhất {0}", formatTime(learner.lastSignInAt))}` : ""}</p>
        </div>
        <div className="admin-row">
          {learner.lock ? <Badge tone="danger" label={msg("Bị khóa")} /> : <Badge tone="success" label={msg("Hoạt động")} />}
          {learner.isAdmin ? <Badge tone="info" label={msg("Quản trị viên")} /> : null}
          {learner.onboarded ? null : <Badge tone="muted" label={msg("Chưa onboarding")} />}
        </div>
      </div>
      <div className="admin-stack">
        <section className="admin-kpis" style={{ marginBottom: 0 }} aria-label={t("Chỉ số chính")}>
          <div className="admin-card admin-kpi"><span className="admin-kpi-label">XP</span><span className="admin-kpi-value">{learner.xp}</span><span className="admin-kpi-note">{learner.level ? t.dynamic(difficultyLabels[learner.level] ?? learner.level) : t("Chưa chọn trình độ")}</span></div>
          <div className="admin-card admin-kpi"><span className="admin-kpi-label">{t("Chuỗi ngày học")}</span><span className="admin-kpi-value">{learner.currentStreak}</span><span className="admin-kpi-note">{t("Dài nhất {0} ngày", learner.longestStreak)}</span></div>
          <div className="admin-card admin-kpi"><span className="admin-kpi-label">{t("Tổng số phiên")}</span><span className="admin-kpi-value">{sessionTotal}</span>
            <span className="admin-kpi-note">{Object.entries(learner.sessions).map(([kind, count]) => `${t.dynamic(kindLabels[kind])} ${count}`).join(" · ")}</span></div>
          <div className="admin-card admin-kpi"><span className="admin-kpi-label">{t("Lần khóa")}</span><span className="admin-kpi-value">{lockHistory.filter((event) => event.action === "USER_LOCK").length}</span><span className="admin-kpi-note">{t("Theo nhật ký thao tác")}</span></div>
        </section>

        <section className="admin-stack" aria-labelledby="learner-lock">
          <h2 id="learner-lock">{t("Tài khoản")}</h2>
          <LearnerLockControl id={learner.id} label={learner.email ?? learner.id.slice(0, 8)} locked={Boolean(learner.lock)} reason={learner.lock?.reason ?? null}
            canLock={!learner.isAdmin && learner.id !== currentAdminId} />
        </section>

        <div className="admin-dash-grid">
          <section className="admin-card" aria-labelledby="learner-recent">
            <div className="admin-card-head"><h2 id="learner-recent">{t("Phiên gần nhất")}</h2><span>{t("10 phiên mới nhất")}</span></div>
            {learner.recent.length ? (
              <table className="admin-table">
                <thead><tr><th>{t("Thời điểm")}</th><th>{t("Loại")}</th><th>{t("Chủ đề")}</th><th>{t("Trạng thái")}</th></tr></thead>
                <tbody>
                  {learner.recent.map((session) => (
                    <tr key={`${session.kind}-${session.id}`}>
                      <td className="nowrap">{formatTime(session.createdAt)}</td>
                      <td>{t.dynamic(kindLabels[session.kind] ?? session.kind)}</td>
                      <td>{session.topic ?? <span className="admin-muted">—</span>}</td>
                      <td>{t.dynamic(sessionStatusLabels[session.status] ?? session.status)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <EmptyState icon={<History />} title={t("Chưa có phiên luyện nào")} hint={t("Người học chưa bắt đầu phiên nào.")} />}
          </section>
          <section className="admin-card" aria-labelledby="learner-locks">
            <div className="admin-card-head"><h2 id="learner-locks">{t("Lịch sử khóa")}</h2><Link href={`/admin/audit?entityType=user&entityId=${learner.id}`}>{t("Xem nhật ký")}</Link></div>
            {lockHistory.length ? (
              <ul className="admin-jobs">
                {lockHistory.map((event) => (
                  <li key={event.id}>
                    <div className="admin-row">
                      <Badge tone={event.action === "USER_LOCK" ? "danger" : "success"} label={event.action === "USER_LOCK" ? msg("Khóa") : msg("Mở khóa")} />
                      <span className="admin-muted">{formatTime(event.createdAt)}</span>
                    </div>
                    {event.reason ? <p className="admin-job-error">{event.reason}</p> : null}
                  </li>
                ))}
              </ul>
            ) : <EmptyState icon={<History />} title={t("Chưa từng bị khóa")} hint={t("Mọi lần khóa và mở khóa sẽ được ghi ở đây.")} />}
          </section>
        </div>
      </div>
    </>
  );
}

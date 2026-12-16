import { History, Inbox, Plus, Search, SearchX } from "lucide-react";
import Link from "next/link";
import { getT } from "../../i18n/server";
import { msg } from "../../i18n/translate";
import type { ModeRef } from "../../modules/admin/questions/repository";
import type { TopicFilters, TopicRow } from "../../modules/admin/topics-input";
import { formatTime } from "./dashboard-view";
import { difficultyLabels } from "./labels";
import { EmptyState } from "./states";
import { Badge } from "./status-badge";
import { TopicForm } from "./topic-form";
import { TopicRowMenu, TopicVisibilityControl } from "./topic-actions";

export async function TopicsView({ topics, total, filters, modes, invalidFilters = false, basePath = "/admin/topics" }: {
  topics: TopicRow[];
  total: number;
  filters: TopicFilters;
  modes: ModeRef[];
  invalidFilters?: boolean;
  basePath?: string;
}) {
  const t = await getT();
  const filtered = Boolean(filters.mode || filters.q || filters.visibility !== "ALL");
  return (
    <>
      <div className="admin-head">
        <div>
          <h1>{t("Chủ đề")}</h1>
          <p>{t("{0} chủ đề dùng chung cho câu hỏi, từ vựng và phiên luyện.", total)}</p>
        </div>
        <Link className="admin-btn" href="/admin/topics/new"><Plus aria-hidden />{t("Thêm chủ đề")}</Link>
      </div>
      {invalidFilters ? <p className="admin-notice" data-tone="warning" style={{ marginBottom: 16 }}>{t("Bộ lọc chưa hợp lệ nên đã được bỏ qua.")}</p> : null}

      <form className="admin-toolbar" method="get" action={basePath} role="search">
        <label className="admin-search">{t("Tìm kiếm")}
          <input type="search" name="q" defaultValue={filters.q ?? ""} placeholder={t("Tên hoặc slug")} />
          <Search aria-hidden />
        </label>
        <label>{t("Chế độ")}
          <select name="mode" defaultValue={filters.mode ?? ""}>
            <option value="">{t("Tất cả")}</option>
            {modes.map((mode) => <option key={mode.id} value={mode.code}>{mode.code}</option>)}
          </select>
        </label>
        <label>{t("Hiển thị")}
          <select name="visibility" defaultValue={filters.visibility}>
            <option value="ALL">{t("Tất cả")}</option>
            <option value="VISIBLE">{t("Đang hiện")}</option>
            <option value="HIDDEN">{t("Đã ẩn")}</option>
          </select>
        </label>
        <button className="admin-btn" type="submit">{t("Lọc")}</button>
        {filtered ? <Link className="admin-btn" data-variant="ghost" href={basePath}>{t("Xóa bộ lọc")}</Link> : null}
      </form>

      {topics.length ? (
        <>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t("Chủ đề")}</th>
                  <th>{t("Chế độ")}</th>
                  <th>{t("Độ khó")}</th>
                  <th className="num">{t("Câu hỏi")}</th>
                  <th className="num">{t("Từ vựng")}</th>
                  <th className="num">{t("Phiên")}</th>
                  <th>{t("Hiển thị")}</th>
                  <th className="actions"><span className="admin-muted">{t("Thao tác")}</span></th>
                </tr>
              </thead>
              <tbody>
                {topics.map((topic) => (
                  <tr key={topic.id}>
                    <td>
                      <Link prefetch={false} href={`/admin/topics/${topic.id}`}>{topic.name}</Link>
                      <div className="admin-code admin-muted">{topic.slug}</div>
                    </td>
                    <td className="nowrap">{topic.modeCode ?? "—"}</td>
                    <td className="nowrap">{topic.difficulty ? t.dynamic(difficultyLabels[topic.difficulty] ?? topic.difficulty) : <span className="admin-muted">—</span>}</td>
                    <td className="num" title={t("Đang dùng / tổng")}>{topic.questionsActive}<span className="admin-muted">/{topic.questionsTotal}</span></td>
                    <td className="num" title={t("Đang dùng / tổng")}>{topic.wordsActive}<span className="admin-muted">/{topic.wordsTotal}</span></td>
                    <td className="num">{topic.sessions}</td>
                    <td><Badge tone={topic.isActive ? "success" : "danger"} label={topic.isActive ? msg("Đang hiện") : msg("Đã ẩn")} /></td>
                    <td className="actions"><TopicRowMenu id={topic.id} name={topic.name} isActive={topic.isActive} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="admin-pager"><span>{t("Hiển thị {0}–{1} trên {2}", 1, topics.length, topics.length)}</span></div>
        </>
      ) : (
        <div className="admin-card">
          {filtered ? (
            <EmptyState icon={<SearchX />} title={t("Không có chủ đề nào khớp bộ lọc")} hint={t("Thử bỏ bớt điều kiện lọc hoặc tìm theo một phần của slug.")}>
              <Link className="admin-btn" data-variant="ghost" href={basePath}>{t("Xóa bộ lọc")}</Link>
            </EmptyState>
          ) : (
            <EmptyState icon={<Inbox />} title={t("Chưa có chủ đề nào")} hint={t("Tạo chủ đề đầu tiên, sau đó thêm câu hỏi hoặc từ vựng vào chủ đề đó.")}>
              <Link className="admin-btn" href="/admin/topics/new"><Plus aria-hidden />{t("Thêm chủ đề")}</Link>
            </EmptyState>
          )}
        </div>
      )}
    </>
  );
}

export async function TopicDetailView({ topic, modes }: { topic: TopicRow; modes: ModeRef[] }) {
  const t = await getT();
  return (
    <>
      <div className="admin-head">
        <div>
          <h1>{topic.name}</h1>
          <p><span className="admin-code">{topic.slug}</span> · {topic.modeCode}{topic.updatedAt ? ` · ${t("cập nhật {0}", formatTime(topic.updatedAt))}` : ""}</p>
        </div>
        <Link className="admin-btn" data-variant="ghost" href={`/admin/audit?entityType=topic&entityId=${topic.id}`}><History aria-hidden />{t("Xem lịch sử thay đổi")}</Link>
      </div>
      <div className="admin-stack">
        <section className="admin-kpis" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))", marginBottom: 0 }} aria-label={t("Chỉ số chính")}>
          <div className="admin-card admin-kpi"><span className="admin-kpi-label">{t("Câu hỏi đang dùng")}</span><span className="admin-kpi-value">{topic.questionsActive}</span><span className="admin-kpi-note">{t("trên tổng {0}", topic.questionsTotal)}</span></div>
          <div className="admin-card admin-kpi"><span className="admin-kpi-label">{t("Từ vựng đang dùng")}</span><span className="admin-kpi-value">{topic.wordsActive}</span><span className="admin-kpi-note">{t("trên tổng {0}", topic.wordsTotal)}</span></div>
          <div className="admin-card admin-kpi"><span className="admin-kpi-label">{t("Phiên luyện")}</span><span className="admin-kpi-value">{topic.sessions}</span><span className="admin-kpi-note">{t("Luyện nói, phát âm và từ vựng")}</span></div>
        </section>
        <section className="admin-stack" aria-labelledby="topic-visibility">
          <h2 id="topic-visibility">{t("Hiển thị")}</h2>
          <TopicVisibilityControl id={topic.id} name={topic.name} isActive={topic.isActive} />
        </section>
        <section className="admin-stack" aria-labelledby="topic-content">
          <h2 id="topic-content">{t("Thông tin")}</h2>
          <TopicForm key={topic.updatedAt ?? topic.id} modes={modes} topic={topic} />
        </section>
      </div>
    </>
  );
}

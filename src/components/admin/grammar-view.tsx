import React from "react";
import { History, Inbox, Info, Plus, Search, SearchX } from "lucide-react";
import Link from "next/link";
import { getT } from "../../i18n/server";
import { grammarFiltersQuery, type GrammarFilters } from "../../modules/admin/grammar/filters";
import type { GrammarUsage } from "../../modules/admin/grammar/repository";
import type { GeneralTopic } from "../../modules/admin/vocabulary/repository";
import { cefrLevels } from "../../modules/profile/types";
import type { GrammarItemRow } from "../../modules/grammar/types";
import { formatTime } from "./dashboard-view";
import { GrammarRowMenu, GrammarStatusControl } from "./grammar-actions";
import { GrammarForm } from "./grammar-form";
import { statusLabels } from "./labels";
import { EmptyState } from "./states";
import { StatusBadge } from "./status-badge";

type GrammarResult = { items: GrammarItemRow[]; total: number; page: number; pageSize: number };

/** `usedBy` maps a slug to the roadmap steps that use it (catalog titles, rendered with t.dynamic). */
export async function GrammarView({ result, filters, topics, usedBy, invalidFilters = false, basePath = "/admin/grammar" }: {
  result: GrammarResult;
  filters: GrammarFilters;
  topics: GeneralTopic[];
  usedBy: Record<string, string[]>;
  invalidFilters?: boolean;
  basePath?: string;
}) {
  const t = await getT();
  const topicNames = new Map(topics.map((topic) => [topic.id, topic.name]));
  const lastPage = Math.max(1, Math.ceil(result.total / result.pageSize));
  const first = result.total ? (result.page - 1) * result.pageSize + 1 : 0;
  const last = Math.min(result.total, result.page * result.pageSize);
  const filtered = Boolean(filters.topicId || filters.cefr || filters.status || filters.q);
  const steps = (slug: string) => (usedBy[slug] ?? []).map((title) => t.dynamic(title));

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>{t("Ngữ pháp")}</h1>
          <p>{t("{0} bài ngữ pháp.", result.total)}</p>
        </div>
        <Link className="admin-btn" href="/admin/grammar/new"><Plus aria-hidden />{t("Thêm bài")}</Link>
      </div>
      {invalidFilters ? <p className="admin-notice" data-tone="warning" style={{ marginBottom: 16 }}>{t("Bộ lọc chưa hợp lệ nên đã được bỏ qua.")}</p> : null}

      <form className="admin-toolbar" method="get" action={basePath} role="search">
        <label className="admin-search">{t("Tìm kiếm")}
          <input type="search" name="q" defaultValue={filters.q ?? ""} placeholder={t("Tiêu đề hoặc đường dẫn")} />
          <Search aria-hidden />
        </label>
        <label>{t("Chủ đề")}
          <select name="topicId" defaultValue={filters.topicId ?? ""}>
            <option value="">{t("Tất cả")}</option>
            {topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.name}{topic.isActive ? "" : ` (${t("đã ẩn")})`}</option>)}
          </select>
        </label>
        <label>{t("CEFR")}
          <select name="cefr" defaultValue={filters.cefr ?? ""}>
            <option value="">{t("Tất cả")}</option>
            {cefrLevels.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label>{t("Trạng thái")}
          <select name="status" defaultValue={filters.status ?? ""}>
            <option value="">{t("Tất cả")}</option>
            {["PUBLISHED", "DRAFT", "ARCHIVED"].map((status) => <option key={status} value={status}>{t.dynamic(statusLabels[status])}</option>)}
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
                  <th>{t("Bài")}</th>
                  <th>{t("CEFR")}</th>
                  <th>{t("Chủ đề")}</th>
                  <th>{t("Lộ trình")}</th>
                  <th>{t("Trạng thái")}</th>
                  <th className="actions"><span className="admin-muted">{t("Thao tác")}</span></th>
                </tr>
              </thead>
              <tbody>
                {result.items.map((item) => (
                  <tr key={item.itemId}>
                    <td>
                      <Link prefetch={false} href={`/admin/grammar/${item.itemId}`}><strong>{item.title}</strong></Link>
                      <div className="admin-muted admin-code" style={{ fontSize: 12.5 }}>{item.slug}</div>
                    </td>
                    <td className="nowrap">{item.cefrLevel}</td>
                    <td>{item.topicId ? topicNames.get(item.topicId) ?? "—" : "—"}</td>
                    <td><div className="admin-clip">{steps(item.slug).join(", ") || "—"}</div></td>
                    <td><StatusBadge status={item.status} /></td>
                    <td className="actions"><GrammarRowMenu id={item.itemId} title={item.title} status={item.status} usedBy={steps(item.slug)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="admin-pager">
            <span>{t("Hiển thị {0}–{1} trên {2}", first, last, result.total)}</span>
            <div className="admin-row">
              {result.page > 1 ? <Link className="admin-btn" data-variant="ghost" data-size="sm" href={`${basePath}?${grammarFiltersQuery(filters, result.page - 1)}`}>{t("Trang trước")}</Link> : null}
              <span>{t("Trang {0}/{1}", result.page, lastPage)}</span>
              {result.page < lastPage ? <Link className="admin-btn" data-variant="ghost" data-size="sm" href={`${basePath}?${grammarFiltersQuery(filters, result.page + 1)}`}>{t("Trang sau")}</Link> : null}
            </div>
          </div>
        </>
      ) : (
        <div className="admin-card">
          {filtered ? (
            <EmptyState icon={<SearchX />} title={t("Không có bài nào khớp bộ lọc")} hint={t("Thử bỏ bớt điều kiện lọc.")}>
              <Link className="admin-btn" data-variant="ghost" href={basePath}>{t("Xóa bộ lọc")}</Link>
            </EmptyState>
          ) : (
            <EmptyState icon={<Inbox />} title={t("Chưa có bài ngữ pháp nào")} hint={t("Thêm bài đầu tiên, hoặc chạy npm run grammar:seed để nạp bộ bài mẫu.")}>
              <Link className="admin-btn" href="/admin/grammar/new"><Plus aria-hidden />{t("Thêm bài")}</Link>
            </EmptyState>
          )}
        </div>
      )}
    </>
  );
}

export async function GrammarDetailView({ item, usage, topics, usedBy }: { item: GrammarItemRow; usage: GrammarUsage; topics: GeneralTopic[]; usedBy: string[] }) {
  const t = await getT();
  const steps = usedBy.map((title) => t.dynamic(title));
  return (
    <>
      <div className="admin-head">
        <div>
          <h1>{item.title}</h1>
          <p><span className="admin-code">{item.slug}</span> · {t("phiên bản {0}", item.version)} · {t("cập nhật {0}", formatTime(item.updatedAt))}</p>
        </div>
        <Link className="admin-btn" data-variant="ghost" href={`/admin/audit?entityType=grammar_item&entityId=${item.itemId}`}><History aria-hidden />{t("Xem lịch sử thay đổi")}</Link>
      </div>
      <div className="admin-stack">
        <p className="admin-notice"><Info aria-hidden /><span>{t("{0} người học đã đánh dấu đã học bài này.", usage.learners)}</span></p>
        <section className="admin-stack" aria-labelledby="grammar-visibility">
          <h2 id="grammar-visibility">{t("Hiển thị")}</h2>
          <GrammarStatusControl id={item.itemId} title={item.title} status={item.status} usedBy={steps} />
        </section>
        <section className="admin-stack" aria-labelledby="grammar-content">
          <h2 id="grammar-content">{t("Nội dung")}</h2>
          <GrammarForm key={item.version} topics={topics} item={item} usedBy={steps} />
        </section>
      </div>
    </>
  );
}

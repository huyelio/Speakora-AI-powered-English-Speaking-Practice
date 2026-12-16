import React from "react";
import { CircleCheck, CircleX, History, Inbox, Plus, Search, SearchX } from "lucide-react";
import Link from "next/link";
import { getT } from "../../i18n/server";
import { ieltsSetFiltersQuery, ieltsSetStatuses, type IeltsSetFilters } from "../../modules/admin/ielts-sets/filters";
import { ieltsSetChecklist } from "../../modules/admin/ielts-sets/input";
import type { IeltsClusterOption, IeltsSetDetail, IeltsSetListItem, IeltsTopic } from "../../modules/admin/ielts-sets/repository";
import { formatTime } from "./dashboard-view";
import { IeltsSetStatusControl } from "./ielts-set-actions";
import { IeltsSetForm } from "./ielts-set-form";
import { statusLabels } from "./labels";
import { EmptyState } from "./states";
import { StatusBadge } from "./status-badge";

type ListResult = { items: IeltsSetListItem[]; total: number; page: number; pageSize: number };
const basePath = "/admin/ielts-sets";

export async function IeltsSetsView({ result, filters, invalidFilters = false }: { result: ListResult; filters: IeltsSetFilters; invalidFilters?: boolean }) {
  const t = await getT();
  const lastPage = Math.max(1, Math.ceil(result.total / result.pageSize));
  const filtered = Boolean(filters.status || filters.q);

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>{t("Bộ đề IELTS")}</h1>
          <p>{t("{0} bộ đề. Mỗi phiên luyện IELTS lấy cả 5 câu từ một bộ đề đã xuất bản.", result.total)}</p>
        </div>
        <Link className="admin-btn" href={`${basePath}/new`}><Plus aria-hidden />{t("Thêm bộ đề")}</Link>
      </div>
      {invalidFilters ? <p className="admin-notice" data-tone="warning" style={{ marginBottom: 16 }}>{t("Bộ lọc chưa hợp lệ nên đã được bỏ qua.")}</p> : null}

      <form className="admin-toolbar" method="get" action={basePath} role="search">
        <label className="admin-search">{t("Tìm kiếm")}
          <input type="search" name="q" defaultValue={filters.q ?? ""} placeholder={t("Mã hoặc tên bộ đề")} />
          <Search aria-hidden />
        </label>
        <label>{t("Trạng thái")}
          <select name="status" defaultValue={filters.status ?? ""}>
            <option value="">{t("Tất cả")}</option>
            {ieltsSetStatuses.map((status) => <option key={status} value={status}>{t.dynamic(statusLabels[status])}</option>)}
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
                  <th>{t("Bộ đề")}</th>
                  <th>{t("Cue card")}</th>
                  <th>{t("Cụm Part 1")}</th>
                  <th>{t("Trạng thái")}</th>
                  <th>{t("Cập nhật")}</th>
                </tr>
              </thead>
              <tbody>
                {result.items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <Link prefetch={false} href={`${basePath}/${item.id}`}><strong>{item.title}</strong></Link>
                      <div className="admin-muted admin-code" style={{ fontSize: 12.5 }}>{item.code}</div>
                    </td>
                    <td><div className="admin-clip" lang="en">{item.cueCard ?? "—"}</div></td>
                    <td className="nowrap">{item.part1Count}</td>
                    <td><StatusBadge status={item.status} /></td>
                    <td className="nowrap">{formatTime(item.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="admin-pager">
            <span>{t("Trang {0}/{1}", result.page, lastPage)}</span>
            <div className="admin-row">
              {result.page > 1 ? <Link className="admin-btn" data-variant="ghost" data-size="sm" href={`${basePath}?${ieltsSetFiltersQuery(filters, result.page - 1)}`}>{t("Trang trước")}</Link> : null}
              {result.page < lastPage ? <Link className="admin-btn" data-variant="ghost" data-size="sm" href={`${basePath}?${ieltsSetFiltersQuery(filters, result.page + 1)}`}>{t("Trang sau")}</Link> : null}
            </div>
          </div>
        </>
      ) : (
        <div className="admin-card">
          {filtered ? (
            <EmptyState icon={<SearchX />} title={t("Không có bộ đề nào khớp bộ lọc")} hint={t("Thử bỏ bớt điều kiện lọc.")}>
              <Link className="admin-btn" data-variant="ghost" href={basePath}>{t("Xóa bộ lọc")}</Link>
            </EmptyState>
          ) : (
            <EmptyState icon={<Inbox />} title={t("Chưa có bộ đề IELTS nào")} hint={t("Thêm bộ đề đầu tiên, hoặc nhập cụm câu hỏi bằng CSV rồi ghép thành bộ đề.")}>
              <Link className="admin-btn" href={`${basePath}/new`}><Plus aria-hidden />{t("Thêm bộ đề")}</Link>
            </EmptyState>
          )}
        </div>
      )}
    </>
  );
}

const partLabels = { PART_1: "Part 1", PART_2_3: "Part 2+3" } as const;
const typeLabels: Record<string, string> = { IELTS_PART_1: "P1", IELTS_PART_2_CUE_CARD: "P2", IELTS_PART_3: "P3" };

export async function IeltsSetDetailView({ set, clusters, topics }: { set: IeltsSetDetail; clusters: IeltsClusterOption[]; topics: IeltsTopic[] }) {
  const t = await getT();
  const checklist = ieltsSetChecklist(set.clusters.map((cluster) => ({ part: cluster.part, questions: cluster.questions.map((q) => ({ type: q.type, status: q.status })) })));
  const reviewCount = set.clusters.flatMap((cluster) => cluster.questions).filter((q) => q.status === "REVIEW" || q.status === "DRAFT").length;
  const rule = (ok: boolean, label: string) => (
    <li className="admin-row" key={label}>{ok ? <CircleCheck aria-hidden color="var(--color-success)" /> : <CircleX aria-hidden color="var(--color-destructive)" />}{label}</li>
  );
  return (
    <>
      <div className="admin-head">
        <div>
          <h1>{set.title}</h1>
          <p><span className="admin-code">{set.code}</span> · {t("phiên bản {0}", set.version)} · {t("cập nhật {0}", formatTime(set.updatedAt))} · {t("{0} phiên luyện", set.sessions)}</p>
        </div>
        <Link className="admin-btn" data-variant="ghost" href={`/admin/audit?entityType=ielts_test_set&entityId=${set.id}`}><History aria-hidden />{t("Xem lịch sử thay đổi")}</Link>
      </div>
      <div className="admin-stack">
        <section className="admin-stack" aria-labelledby="ielts-set-status">
          <h2 id="ielts-set-status">{t("Trạng thái")}</h2>
          <IeltsSetStatusControl id={set.id} title={set.title} status={set.status} reviewCount={reviewCount} />
          <ul className="admin-card admin-stack" style={{ listStyle: "none", margin: 0 }} aria-label={t("Điều kiện xuất bản")}>
            {rule(checklist.part1, t("Có một cụm Part 1 với ít nhất 2 câu"))}
            {rule(checklist.cueCard, t("Có đúng 1 cue card Part 2"))}
            {rule(checklist.part3, t("Có ít nhất 2 câu Part 3 đi kèm cue card"))}
          </ul>
        </section>
        <section className="admin-stack" aria-labelledby="ielts-set-questions">
          <h2 id="ielts-set-questions">{t("Câu hỏi trong bộ đề")}</h2>
          <p className="admin-muted">{t("Sửa nội dung một câu ở trang câu hỏi. Cụm Part 1 có thể đang dùng chung với bộ đề khác.")}</p>
          {set.clusters.map((cluster) => (
            <div className="admin-table-wrap" key={cluster.groupId}>
              <table className="admin-table">
                <caption style={{ textAlign: "left", padding: "8px 0" }}>
                  <strong>{partLabels[cluster.part]}</strong> · <span className="admin-code">{cluster.code}</span> · <span lang="en">{cluster.title}</span>
                </caption>
                <thead>
                  <tr><th>{t("Mã")}</th><th>{t("Loại")}</th><th>{t("Câu hỏi")}</th><th>{t("Chủ đề")}</th><th>{t("Trạng thái")}</th></tr>
                </thead>
                <tbody>
                  {cluster.questions.map((question) => (
                    <tr key={question.id}>
                      <td className="nowrap"><Link className="admin-code" prefetch={false} href={`/admin/questions/${question.id}`}>{question.code}</Link></td>
                      <td className="nowrap">{typeLabels[question.type] ?? question.type}</td>
                      <td lang="en">{question.prompt}</td>
                      <td>{question.topicName ?? "—"}</td>
                      <td><StatusBadge status={question.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </section>
        <section className="admin-stack" aria-labelledby="ielts-set-content">
          <h2 id="ielts-set-content">{t("Thành phần bộ đề")}</h2>
          <IeltsSetForm key={set.version} clusters={clusters} topics={topics} set={set} />
        </section>
      </div>
    </>
  );
}

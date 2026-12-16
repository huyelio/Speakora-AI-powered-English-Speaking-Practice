import { FileSpreadsheet, Inbox, Plus, Search, SearchX, Upload } from "lucide-react";
import Link from "next/link";
import { getT } from "../../i18n/server";
import type { QuestionFilters } from "../../modules/admin/questions/filters";
import { QUESTION_STATUSES } from "../../modules/admin/questions/input";
import type { QuestionReference, QuestionRow } from "../../modules/admin/questions/repository";
import { difficultyLabels, statusLabels } from "./labels";
import { QuestionRowMenu } from "./question-row-menu";
import { EmptyState } from "./states";
import { StatusBadge } from "./status-badge";

type ListResult = { items: QuestionRow[]; total: number; page: number; pageSize: number };

function pageHref(basePath: string, filters: QuestionFilters, page: number) {
  const params = new URLSearchParams();
  for (const key of ["mode", "topicId", "difficulty", "status", "q"] as const) {
    const value = filters[key];
    if (value) params.set(key, value);
  }
  params.set("page", String(page));
  return `${basePath}?${params}`;
}

export async function QuestionsView({ result, filters, reference, invalidFilters = false, basePath = "/admin/questions" }: {
  result: ListResult;
  filters: QuestionFilters;
  reference: QuestionReference;
  invalidFilters?: boolean;
  basePath?: string;
}) {
  const t = await getT();
  const modes = new Map(reference.modes.map((mode) => [mode.id, mode.code]));
  const types = new Map(reference.questionTypes.map((type) => [type.id, type.name]));
  const topics = new Map(reference.topics.map((topic) => [topic.id, topic]));
  const lastPage = Math.max(1, Math.ceil(result.total / result.pageSize));
  const first = result.total ? (result.page - 1) * result.pageSize + 1 : 0;
  const last = Math.min(result.total, result.page * result.pageSize);
  const filtered = Boolean(filters.mode || filters.topicId || filters.difficulty || filters.status || filters.q);

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>{t("Ngân hàng câu hỏi")}</h1>
          <p>{t("{0} câu hỏi", result.total)}</p>
        </div>
        <div className="admin-row">
          <Link className="admin-btn" data-variant="ghost" href="/admin/questions/import"><Upload aria-hidden />{t("Nhập CSV")}</Link>
          <Link className="admin-btn" href="/admin/questions/new"><Plus aria-hidden />{t("Thêm câu hỏi")}</Link>
        </div>
      </div>

      {invalidFilters ? <p className="admin-notice" data-tone="warning" style={{ marginBottom: 16 }}>{t("Bộ lọc chưa hợp lệ nên đã được bỏ qua.")}</p> : null}

      <form className="admin-toolbar" method="get" action={basePath} role="search">
        <label className="admin-search">{t("Tìm kiếm")}
          <input type="search" name="q" defaultValue={filters.q ?? ""} placeholder={t("Mã hoặc nội dung câu hỏi")} />
          <Search aria-hidden />
        </label>
        <label>{t("Chế độ")}
          <select name="mode" defaultValue={filters.mode ?? ""}>
            <option value="">{t("Tất cả")}</option>
            {reference.modes.map((mode) => <option key={mode.id} value={mode.code}>{mode.code}</option>)}
          </select>
        </label>
        <label>{t("Chủ đề")}
          <select name="topicId" defaultValue={filters.topicId ?? ""}>
            <option value="">{t("Tất cả")}</option>
            {reference.modes.map((mode) => (
              <optgroup key={mode.id} label={mode.code}>
                {reference.topics.filter((topic) => topic.modeId === mode.id).map((topic) => (
                  <option key={topic.id} value={topic.id}>{topic.name}{topic.isActive ? "" : ` (${t("đã ẩn")})`}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label>{t("Độ khó")}
          <select name="difficulty" defaultValue={filters.difficulty ?? ""}>
            <option value="">{t("Tất cả")}</option>
            {Object.entries(difficultyLabels).map(([value, label]) => <option key={value} value={value}>{t.dynamic(label)}</option>)}
          </select>
        </label>
        <label>{t("Trạng thái")}
          <select name="status" defaultValue={filters.status ?? ""}>
            <option value="">{t("Tất cả")}</option>
            {QUESTION_STATUSES.map((status) => <option key={status} value={status}>{t.dynamic(statusLabels[status])}</option>)}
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
                  <th>{t("Mã")}</th>
                  <th>{t("Nội dung")}</th>
                  <th>{t("Chế độ")}</th>
                  <th>{t("Loại")}</th>
                  <th>{t("Chủ đề")}</th>
                  <th>{t("Độ khó")}</th>
                  <th>{t("Trạng thái")}</th>
                  <th className="num">{t("Phiên bản")}</th>
                  <th className="actions"><span className="admin-muted">{t("Thao tác")}</span></th>
                </tr>
              </thead>
              <tbody>
                {result.items.map((question) => {
                  const topic = question.topicId ? topics.get(question.topicId) : null;
                  return (
                    <tr key={question.id}>
                      <td className="admin-code"><Link prefetch={false} href={`/admin/questions/${question.id}`}>{question.code}</Link></td>
                      <td><div className="admin-clip">{question.promptText}</div></td>
                      <td className="nowrap">{modes.get(question.modeId)}</td>
                      <td>{types.get(question.questionTypeId)}</td>
                      <td>{topic ? `${topic.name}${topic.isActive ? "" : ` (${t("đã ẩn")})`}` : "—"}</td>
                      <td className="nowrap">{t.dynamic(difficultyLabels[question.difficulty] ?? question.difficulty)}</td>
                      <td><StatusBadge status={question.status} /></td>
                      <td className="num">{question.version}</td>
                      <td className="actions"><QuestionRowMenu id={question.id} code={question.code} status={question.status} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="admin-pager">
            <span>{t("Hiển thị {0}–{1} trên {2}", first, last, result.total)}</span>
            <div className="admin-row">
              {result.page > 1
                ? <Link className="admin-btn" data-variant="ghost" data-size="sm" href={pageHref(basePath, filters, result.page - 1)}>{t("Trang trước")}</Link>
                : <span className="admin-btn" data-variant="ghost" data-size="sm" aria-disabled="true" style={{ opacity: 0.5 }}>{t("Trang trước")}</span>}
              <span>{t("Trang {0}/{1}", result.page, lastPage)}</span>
              {result.page < lastPage
                ? <Link className="admin-btn" data-variant="ghost" data-size="sm" href={pageHref(basePath, filters, result.page + 1)}>{t("Trang sau")}</Link>
                : <span className="admin-btn" data-variant="ghost" data-size="sm" aria-disabled="true" style={{ opacity: 0.5 }}>{t("Trang sau")}</span>}
            </div>
          </div>
        </>
      ) : (
        <div className="admin-card">
          {filtered ? (
            <EmptyState icon={<SearchX />} title={t("Không có câu hỏi nào khớp bộ lọc")} hint={t("Thử bỏ bớt điều kiện lọc, hoặc tìm theo một phần mã câu hỏi như IELTS_T01.")}>
              <Link className="admin-btn" data-variant="ghost" href={basePath}>{t("Xóa bộ lọc")}</Link>
            </EmptyState>
          ) : (
            <EmptyState icon={<Inbox />} title={t("Ngân hàng câu hỏi đang trống")} hint={t("Nhập một tệp CSV để thêm nhiều câu cùng lúc, hoặc thêm từng câu bằng tay.")}>
              <Link className="admin-btn" href="/admin/questions/import"><FileSpreadsheet aria-hidden />{t("Nhập CSV")}</Link>
              <Link className="admin-btn" data-variant="ghost" href="/admin/questions/new"><Plus aria-hidden />{t("Thêm câu hỏi")}</Link>
            </EmptyState>
          )}
        </div>
      )}
    </>
  );
}

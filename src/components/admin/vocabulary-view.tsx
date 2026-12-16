import { History, Info, Inbox, Plus, Search, SearchX, Upload } from "lucide-react";
import Link from "next/link";
import { getT } from "../../i18n/server";
import { CEFR_LEVELS } from "../../modules/vocabulary/import-rows";
import { vocabularyFiltersQuery, type VocabularyFilters } from "../../modules/admin/vocabulary/filters";
import type { GeneralTopic, WordRow } from "../../modules/admin/vocabulary/repository";
import { formatTime } from "./dashboard-view";
import { difficultyLabels, statusLabels } from "./labels";
import { EmptyState } from "./states";
import { StatusBadge } from "./status-badge";
import { VocabularyForm } from "./vocabulary-form";
import { WordRowMenu, WordStatusControl } from "./vocabulary-actions";

type WordsResult = { items: WordRow[]; total: number; page: number; pageSize: number };

export async function VocabularyView({ result, filters, topics, invalidFilters = false, basePath = "/admin/vocabulary" }: {
  result: WordsResult;
  filters: VocabularyFilters;
  topics: GeneralTopic[];
  invalidFilters?: boolean;
  basePath?: string;
}) {
  const t = await getT();
  const topicNames = new Map(topics.map((topic) => [topic.id, topic.name]));
  const lastPage = Math.max(1, Math.ceil(result.total / result.pageSize));
  const first = result.total ? (result.page - 1) * result.pageSize + 1 : 0;
  const last = Math.min(result.total, result.page * result.pageSize);
  const filtered = Boolean(filters.topicId || filters.level || filters.cefr || filters.status || filters.q);

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>{t("Từ vựng")}</h1>
          <p>{t("{0} từ trong các chủ đề General.", result.total)}</p>
        </div>
        <div className="admin-row">
          <Link className="admin-btn" data-variant="ghost" href="/admin/vocabulary/import"><Upload aria-hidden />{t("Nhập JSONL")}</Link>
          <Link className="admin-btn" href="/admin/vocabulary/new"><Plus aria-hidden />{t("Thêm từ")}</Link>
        </div>
      </div>
      {invalidFilters ? <p className="admin-notice" data-tone="warning" style={{ marginBottom: 16 }}>{t("Bộ lọc chưa hợp lệ nên đã được bỏ qua.")}</p> : null}

      <form className="admin-toolbar" method="get" action={basePath} role="search">
        <label className="admin-search">{t("Tìm kiếm")}
          <input type="search" name="q" defaultValue={filters.q ?? ""} placeholder={t("Từ hoặc nghĩa tiếng Việt")} />
          <Search aria-hidden />
        </label>
        <label>{t("Chủ đề")}
          <select name="topicId" defaultValue={filters.topicId ?? ""}>
            <option value="">{t("Tất cả")}</option>
            {topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.name}{topic.isActive ? "" : ` (${t("đã ẩn")})`}</option>)}
          </select>
        </label>
        <label>{t("Trình độ")}
          <select name="level" defaultValue={filters.level ?? ""}>
            <option value="">{t("Tất cả")}</option>
            {Object.entries(difficultyLabels).map(([value, label]) => <option key={value} value={value}>{t.dynamic(label)}</option>)}
          </select>
        </label>
        <label>{t("CEFR")}
          <select name="cefr" defaultValue={filters.cefr ?? ""}>
            <option value="">{t("Tất cả")}</option>
            {CEFR_LEVELS.map((value) => <option key={value} value={value}>{value}</option>)}
            <option value="NONE">{t("Chưa gắn")}</option>
          </select>
        </label>
        <label>{t("Trạng thái")}
          <select name="status" defaultValue={filters.status ?? ""}>
            <option value="">{t("Tất cả")}</option>
            {["ACTIVE", "DRAFT", "ARCHIVED"].map((status) => <option key={status} value={status}>{t.dynamic(statusLabels[status])}</option>)}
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
                  <th>{t("Từ")}</th>
                  <th>{t("Nghĩa")}</th>
                  <th>{t("Chủ đề")}</th>
                  <th>{t("Trình độ")}</th>
                  <th>{t("Trạng thái")}</th>
                  <th className="actions"><span className="admin-muted">{t("Thao tác")}</span></th>
                </tr>
              </thead>
              <tbody>
                {result.items.map((word) => (
                  <tr key={word.id}>
                    <td>
                      <Link prefetch={false} href={`/admin/vocabulary/${word.id}`}><strong>{word.word}</strong></Link>
                      {word.pronunciationIpa ? <div className="admin-muted" style={{ fontSize: 12.5 }}>{word.pronunciationIpa}</div> : null}
                    </td>
                    <td><div className="admin-clip">{word.meaningVi}</div></td>
                    <td>{topicNames.get(word.topicId) ?? "—"}</td>
                    <td className="nowrap">{t.dynamic(difficultyLabels[word.level] ?? word.level)}{word.cefrLevel ? <span className="admin-muted"> · {word.cefrLevel}</span> : null}</td>
                    <td><StatusBadge status={word.status} /></td>
                    <td className="actions"><WordRowMenu id={word.id} word={word.word} status={word.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="admin-pager">
            <span>{t("Hiển thị {0}–{1} trên {2}", first, last, result.total)}</span>
            <div className="admin-row">
              {result.page > 1 ? <Link className="admin-btn" data-variant="ghost" data-size="sm" href={`${basePath}?${vocabularyFiltersQuery(filters, result.page - 1)}`}>{t("Trang trước")}</Link> : null}
              <span>{t("Trang {0}/{1}", result.page, lastPage)}</span>
              {result.page < lastPage ? <Link className="admin-btn" data-variant="ghost" data-size="sm" href={`${basePath}?${vocabularyFiltersQuery(filters, result.page + 1)}`}>{t("Trang sau")}</Link> : null}
            </div>
          </div>
        </>
      ) : (
        <div className="admin-card">
          {filtered ? (
            <EmptyState icon={<SearchX />} title={t("Không có từ nào khớp bộ lọc")} hint={t("Thử bỏ bớt điều kiện lọc hoặc tìm theo một phần của từ.")}>
              <Link className="admin-btn" data-variant="ghost" href={basePath}>{t("Xóa bộ lọc")}</Link>
            </EmptyState>
          ) : (
            <EmptyState icon={<Inbox />} title={t("Kho từ vựng đang trống")} hint={t("Nhập một tệp JSONL để thêm nhiều từ cùng lúc, hoặc thêm từng từ bằng tay.")}>
              <Link className="admin-btn" href="/admin/vocabulary/import"><Upload aria-hidden />{t("Nhập JSONL")}</Link>
              <Link className="admin-btn" data-variant="ghost" href="/admin/vocabulary/new"><Plus aria-hidden />{t("Thêm từ")}</Link>
            </EmptyState>
          )}
        </div>
      )}
    </>
  );
}

export async function WordDetailView({ word, usage, topics }: { word: WordRow; usage: { learners: number; sessions: number }; topics: GeneralTopic[] }) {
  const t = await getT();
  return (
    <>
      <div className="admin-head">
        <div>
          <h1>{word.word}</h1>
          <p>{word.pronunciationIpa ? `${word.pronunciationIpa} · ` : ""}{t("cập nhật {0}", formatTime(word.updatedAt))}{word.source ? <> · <span className="admin-code">{word.source}::{word.sourceRef}</span></> : null}</p>
        </div>
        <Link className="admin-btn" data-variant="ghost" href={`/admin/audit?entityType=vocabulary_item&entityId=${word.id}`}><History aria-hidden />{t("Xem lịch sử thay đổi")}</Link>
      </div>
      <div className="admin-stack">
        <p className="admin-notice"><Info aria-hidden />
          <span>{t("Từ này đã xuất hiện trong {0} phiên của {1} người học. Các phiên đó giữ bản chụp nội dung, nhưng lịch sử ôn tập gắn với từ theo mã, không theo chữ.", usage.sessions, usage.learners)}</span>
        </p>
        <section className="admin-stack" aria-labelledby="word-visibility">
          <h2 id="word-visibility">{t("Hiển thị")}</h2>
          <WordStatusControl id={word.id} word={word.word} status={word.status} />
        </section>
        <section className="admin-stack" aria-labelledby="word-content">
          <h2 id="word-content">{t("Nội dung")}</h2>
          <VocabularyForm key={word.updatedAt} topics={topics} word={word} learners={usage.learners} />
        </section>
      </div>
    </>
  );
}

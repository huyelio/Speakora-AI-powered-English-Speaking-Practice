"use client";

import React, { useState, type FormEvent, type ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useT } from "../../i18n/client";
import { ieltsSetLimits as limits, PART1_REUSE_LIMIT } from "../../modules/admin/ielts-sets/input";
import type { IeltsClusterOption, IeltsSetDetail, IeltsTopic } from "../../modules/admin/ielts-sets/repository";
import { useToast } from "./toast";

type ApiError = { error?: { message?: string; details?: { fields?: Record<string, string> } } };
type Part1State = { key: number; kind: "existing"; groupId: string } | { key: number; kind: "new"; topicId: string; questions: string };
type Part3State = { topicId: string; questions: string };
type Part23State =
  | { kind: "existing"; groupId: string }
  | { kind: "new"; topicId: string; prompt: string; bullets: string; part3: Part3State[] };

/** One question per line; blank lines are dropped. */
const splitLines = (text: string) => text.split("\n").map((line) => line.trim()).filter(Boolean);

let nextKey = 0;
const emptyPart3 = (): Part3State => ({ topicId: "", questions: "" });

function initialState(set?: IeltsSetDetail) {
  const cueCard = set?.clusters.find((cluster) => cluster.part === "PART_2_3");
  return {
    code: set?.code ?? "IELTS_",
    title: set?.title ?? "",
    part1: set
      ? set.clusters.filter((cluster) => cluster.part === "PART_1").map((cluster): Part1State => ({ key: nextKey++, kind: "existing", groupId: cluster.groupId }))
      : [{ key: nextKey++, kind: "new", topicId: "", questions: "" } as Part1State],
    part23: (cueCard
      ? { kind: "existing", groupId: cueCard.groupId }
      : { kind: "new", topicId: "", prompt: "", bullets: "", part3: [emptyPart3(), emptyPart3()] }) as Part23State,
  };
}

type FormState = ReturnType<typeof initialState>;

function toBody(state: FormState) {
  return {
    title: state.title,
    part1: state.part1.map((entry) => (entry.kind === "existing"
      ? { groupId: entry.groupId }
      : { new: { topicId: entry.topicId, questions: splitLines(entry.questions) } })),
    part23: state.part23.kind === "existing"
      ? { groupId: state.part23.groupId }
      : {
        new: {
          topicId: state.part23.topicId,
          cueCard: { prompt: state.part23.prompt, bullets: splitLines(state.part23.bullets) },
          part3: state.part23.part3.map((topic) => ({ topicId: topic.topicId, questions: splitLines(topic.questions) })),
        },
      },
  };
}

type NewCueCardState = Extract<Part23State, { kind: "new" }>;

function NewCueCard({ state, onChange, setPart3, topicSelect, error, removeButton }: {
  state: NewCueCardState;
  onChange: (state: NewCueCardState) => void;
  setPart3: (index: number, patch: Partial<Part3State>) => void;
  topicSelect: (value: string, onChange: (value: string) => void, label: string, errorKey: string) => ReactNode;
  error: (key: string) => ReactNode;
  removeButton: (label: string, onClick: () => void) => ReactNode;
}) {
  const t = useT();
  return (
    <>
      <div className="admin-form-grid" style={{ alignItems: "start" }}>
        {topicSelect(state.topicId, (value) => onChange({ ...state, topicId: value }), t("Chủ đề của cue card"), "part23.topicId")}
        <label>{t("Đề bài Part 2 (bắt đầu bằng Describe…)")}
          <input type="text" lang="en" value={state.prompt} maxLength={limits.question} required onChange={(event) => onChange({ ...state, prompt: event.target.value })} />
          {error("part23.prompt")}
        </label>
      </div>
      <label>{t("Gợi ý “You should say” (mỗi dòng một ý, tối đa {0}; ý cuối thường bắt đầu bằng explain)", limits.bullets)}
        <textarea lang="en" rows={5} value={state.bullets} onChange={(event) => onChange({ ...state, bullets: event.target.value })} />
        {error("part23.bullets")}
      </label>
      {error("part23.part3")}
      {state.part3.map((topic, index) => (
        <div className="admin-fieldset-item" key={index}>
          <div className="admin-form-grid" style={{ alignItems: "start" }}>
            {topicSelect(topic.topicId, (value) => setPart3(index, { topicId: value }), t("Chủ đề thảo luận {0}", index + 1), `part23.part3.${index}.topicId`)}
            <label>{t("Câu hỏi Part 3 (mỗi dòng một câu, từ dễ đến khó)")}
              <textarea lang="en" rows={5} value={topic.questions} onChange={(event) => setPart3(index, { questions: event.target.value })} />
            </label>
          </div>
          {state.part3.length > 1 ? <div className="admin-row">{removeButton(t("Bỏ chủ đề này"), () => onChange({ ...state, part3: state.part3.filter((_, at) => at !== index) }))}</div> : null}
        </div>
      ))}
      {state.part3.length < limits.part3Topics ? (
        <div className="admin-row">
          <button type="button" className="admin-btn" data-variant="ghost" onClick={() => onChange({ ...state, part3: [...state.part3, emptyPart3()] })}>
            <Plus aria-hidden />{t("Thêm chủ đề thảo luận")}
          </button>
        </div>
      ) : null}
    </>
  );
}

export function IeltsSetForm({ clusters, topics, set }: { clusters: IeltsClusterOption[]; topics: IeltsTopic[]; set?: IeltsSetDetail }) {
  const t = useT();
  const router = useRouter();
  const notify = useToast();
  const editing = Boolean(set);
  const [state, setState] = useState(() => initialState(set));
  const [fields, setFields] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const otherSets = (cluster: IeltsClusterOption) => cluster.usedBy.filter((use) => use.setId !== set?.id);
  const part1Options = clusters.filter((cluster) => cluster.part === "PART_1")
    .sort((a, b) => otherSets(a).length - otherSets(b).length || a.code.localeCompare(b.code));
  const cueCardOptions = clusters.filter((cluster) => cluster.part === "PART_2_3" && !otherSets(cluster).length);
  const chosen = new Set(state.part1.flatMap((entry) => (entry.kind === "existing" ? [entry.groupId] : [])));

  const setPart1 = (index: number, entry: Part1State) => setState((current) => ({ ...current, part1: current.part1.map((item, at) => (at === index ? entry : item)) }));
  const setPart23 = (part23: Part23State) => setState((current) => ({ ...current, part23 }));
  const setPart3 = (index: number, patch: Partial<Part3State>) => {
    if (state.part23.kind !== "new") return;
    setPart23({ ...state.part23, part3: state.part23.part3.map((topic, at) => (at === index ? { ...topic, ...patch } : topic)) });
  };

  async function submit(event: FormEvent, publish: boolean) {
    event.preventDefault();
    setSaving(true);
    setFields({});
    const body = editing
      ? { ...toBody(state), expectedVersion: set!.version }
      : { ...toBody(state), code: state.code, status: publish ? "PUBLISHED" : "DRAFT" };
    try {
      const response = await fetch(editing ? `/api/admin/ielts-sets/${set!.id}` : "/api/admin/ielts-sets", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await response.json().catch(() => ({}))) as ApiError & { item?: { id: string; title: string } };
      if (!response.ok || !payload.item) {
        setFields(payload.error?.details?.fields ?? {});
        notify("error", t.dynamic(payload.error?.message) ?? t("Không thể lưu bộ đề. Hãy thử lại."));
        return;
      }
      notify("success", editing ? t("Đã lưu bộ đề “{0}”.", payload.item.title) : t("Đã thêm bộ đề “{0}”.", payload.item.title));
      router.push(`/admin/ielts-sets/${payload.item.id}`);
      router.refresh();
    } catch {
      notify("error", t("Không thể lưu bộ đề. Hãy thử lại."));
    } finally {
      setSaving(false);
    }
  }

  const error = (key: string): ReactNode => (fields[key] ? <span className="admin-field-error">{t.dynamic(fields[key])}</span> : null);
  const topicSelect = (value: string, onChange: (value: string) => void, label: string, errorKey: string) => (
    <label>{label}
      <select value={value} required onChange={(event) => onChange(event.target.value)}>
        <option value="">{t("Chọn chủ đề")}</option>
        {topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.name}{topic.isActive ? "" : ` (${t("đã ẩn")})`}</option>)}
      </select>
      {error(errorKey)}
    </label>
  );
  const removeButton = (label: string, onClick: () => void) => (
    <button type="button" className="admin-btn" data-variant="ghost" data-size="sm" onClick={onClick}><Trash2 aria-hidden />{label}</button>
  );

  return (
    <form className="admin-form admin-card" onSubmit={(event) => submit(event, false)}>
      <div className="admin-form-grid" style={{ alignItems: "start" }}>
        {editing ? (
          <label>{t("Mã bộ đề")}<input type="text" value={state.code} readOnly /></label>
        ) : (
          <label>{t("Mã bộ đề (không đổi được sau khi tạo)")}
            <input type="text" value={state.code} maxLength={limits.code} required onChange={(event) => setState({ ...state, code: event.target.value.toUpperCase() })} />
            {error("code")}
          </label>
        )}
        <label>{t("Tên bộ đề")}
          <input type="text" value={state.title} maxLength={limits.title} required onChange={(event) => setState({ ...state, title: event.target.value })} />
          {error("title")}
        </label>
      </div>

      <fieldset className="admin-fieldset">
        <legend>{t("Part 1: cụm câu hỏi theo chủ đề nhỏ")}</legend>
        <p className="admin-muted">{t("Mỗi phiên lấy 2 câu trong một cụm. Một cụm Part 1 dùng chung được tối đa {0} bộ đề, nên ưu tiên tạo cụm mới.", PART1_REUSE_LIMIT)}</p>
        {error("part1")}
        {state.part1.map((entry, index) => (
          <div className="admin-fieldset-item" key={entry.key}>
            {entry.kind === "existing" ? (
              <label>{t("Cụm có sẵn")}
                <select value={entry.groupId} required onChange={(event) => setPart1(index, { ...entry, groupId: event.target.value })}>
                  <option value="">{t("Chọn cụm")}</option>
                  {part1Options.map((cluster) => {
                    const uses = otherSets(cluster).length;
                    const full = uses >= PART1_REUSE_LIMIT || (chosen.has(cluster.groupId) && cluster.groupId !== entry.groupId);
                    return (
                      <option key={cluster.groupId} value={cluster.groupId} disabled={full}>
                        {`${cluster.code} · ${cluster.title} · ${t("{0} câu", cluster.questions)} · ${t("đang dùng ở {0} bộ", uses)}`}
                      </option>
                    );
                  })}
                </select>
                {error(`part1.${index}`)}
              </label>
            ) : (
              <div className="admin-form-grid" style={{ alignItems: "start" }}>
                {topicSelect(entry.topicId, (value) => setPart1(index, { ...entry, topicId: value }), t("Chủ đề của cụm mới"), `part1.${index}.topicId`)}
                <label>{t("Câu hỏi Part 1 (mỗi dòng một câu, {0}–{1} câu)", limits.part1Questions.min, limits.part1Questions.max)}
                  <textarea lang="en" rows={5} value={entry.questions} onChange={(event) => setPart1(index, { ...entry, questions: event.target.value })} />
                  {error(`part1.${index}.questions`)}
                </label>
              </div>
            )}
            <div className="admin-row">{removeButton(t("Bỏ cụm này"), () => setState({ ...state, part1: state.part1.filter((_, at) => at !== index) }))}</div>
          </div>
        ))}
        {state.part1.length < limits.part1Clusters ? (
          <div className="admin-row">
            <button type="button" className="admin-btn" data-variant="ghost" onClick={() => setState({ ...state, part1: [...state.part1, { key: nextKey++, kind: "new", topicId: "", questions: "" }] })}>
              <Plus aria-hidden />{t("Tạo cụm mới")}
            </button>
            <button type="button" className="admin-btn" data-variant="ghost" onClick={() => setState({ ...state, part1: [...state.part1, { key: nextKey++, kind: "existing", groupId: "" }] })}>
              <Plus aria-hidden />{t("Chọn cụm có sẵn")}
            </button>
          </div>
        ) : null}
      </fieldset>

      <fieldset className="admin-fieldset">
        <legend>{t("Part 2 và Part 3: cue card và câu hỏi thảo luận")}</legend>
        <p className="admin-muted">{t("Mỗi bộ đề có riêng một cụm Part 2+3. Phiên luyện lấy 2 câu Part 3 liền nhau cùng chủ đề.")}</p>
        {error("part23")}
        <div className="admin-row">
          <label className="admin-row" style={{ display: "flex", flex: "none", fontWeight: 500 }}>
            <input type="radio" name="part23-kind" checked={state.part23.kind === "new"}
              onChange={() => setPart23({ kind: "new", topicId: "", prompt: "", bullets: "", part3: [emptyPart3(), emptyPart3()] })} />
            {t("Nhập cue card mới")}
          </label>
          <label className="admin-row" style={{ display: "flex", flex: "none", fontWeight: 500 }}>
            <input type="radio" name="part23-kind" checked={state.part23.kind === "existing"} onChange={() => setPart23({ kind: "existing", groupId: "" })} />
            {t("Chọn cụm có sẵn ({0} cụm chưa thuộc bộ nào)", cueCardOptions.length)}
          </label>
        </div>
        {state.part23.kind === "existing" ? (
          <label>{t("Cụm Part 2+3")}
            <select value={state.part23.groupId} required onChange={(event) => setPart23({ kind: "existing", groupId: event.target.value })}>
              <option value="">{t("Chọn cụm")}</option>
              {cueCardOptions.map((cluster) => (
                <option key={cluster.groupId} value={cluster.groupId}>{`${cluster.code} · ${cluster.title} · ${t("{0} câu", cluster.questions)}`}</option>
              ))}
            </select>
          </label>
        ) : (
          <NewCueCard state={state.part23} onChange={setPart23} setPart3={setPart3} topicSelect={topicSelect} error={error} removeButton={removeButton} />
        )}
      </fieldset>

      <div className="admin-row">
        <button className="admin-btn" type="submit" disabled={saving}>{saving ? t("Đang lưu...") : editing ? t("Lưu thay đổi") : t("Lưu nháp")}</button>
        {editing ? null : (
          <button className="admin-btn" type="button" data-variant="ghost" disabled={saving} onClick={(event) => submit(event, true)}>{t("Lưu và xuất bản")}</button>
        )}
      </div>
    </form>
  );
}

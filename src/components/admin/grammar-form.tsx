"use client";

import React, { useState, type FormEvent, type ReactNode } from "react";
import { Eye, EyeOff, Plus, Trash2, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useT } from "../../i18n/client";
import { msg } from "../../i18n/translate";
import type { GeneralTopic } from "../../modules/admin/vocabulary/repository";
import { cefrLevels } from "../../modules/profile/types";
import { grammarLimits as limits, patternForms, type GrammarItemRow, type GrammarLessonContent, type PatternForm } from "../../modules/grammar/types";
import { GrammarLesson } from "../grammar/grammar-lesson";
import { useToast } from "./toast";

type ApiError = { error?: { message?: string; details?: { fields?: Record<string, string> } } };

type ExampleState = { id?: string; en: string; vi: string };
type PatternState = { id?: string; form: PatternForm | ""; pattern: string; meaningVi: string; examples: ExampleState[] };
type MistakeState = { wrong: string; correct: string; noteVi: string };
type QuizState = { prompt: string; options: string[]; answerIndex: number; explainVi: string };

const formLabels: Record<PatternForm, string> = { AFFIRMATIVE: msg("Khẳng định"), NEGATIVE: msg("Phủ định"), QUESTION: msg("Dạng câu hỏi") };
const emptyPattern = (): PatternState => ({ form: "", pattern: "", meaningVi: "", examples: [{ en: "", vi: "" }] });
const emptyQuiz = (): QuizState => ({ prompt: "", options: ["", ""], answerIndex: 0, explainVi: "" });

function initialState(item?: GrammarItemRow) {
  return {
    slug: item?.slug ?? "",
    title: item?.title ?? "",
    cefrLevel: item?.cefrLevel ?? "A1",
    topicId: item?.topicId ?? "",
    tags: item?.tags.join(", ") ?? "",
    explanation: item?.explanation ?? "",
    patterns: item?.patterns.map((pattern) => ({ ...pattern, form: pattern.form ?? "" as const, examples: pattern.examples.map((example) => ({ ...example })) })) ?? [emptyPattern()],
    mistakes: item?.commonMistakes.map((mistake) => ({ ...mistake, noteVi: mistake.noteVi ?? "" })) ?? [],
    quiz: item?.quiz.map((question) => ({ ...question, options: [...question.options], explainVi: question.explainVi ?? "" })) ?? [],
    speakingQuestion: item?.speakingPrompt?.question ?? "",
    sampleId: item?.speakingPrompt?.sample.id,
    sampleEn: item?.speakingPrompt?.sample.en ?? "",
    sampleVi: item?.speakingPrompt?.sample.vi ?? "",
  };
}

type FormState = ReturnType<typeof initialState>;

function toBody(state: FormState) {
  return {
    title: state.title,
    cefrLevel: state.cefrLevel,
    topicId: state.topicId || null,
    tags: state.tags.split(",").map((tag) => tag.trim()).filter(Boolean),
    explanation: state.explanation,
    patterns: state.patterns.map((pattern) => ({ ...pattern, form: pattern.form || null })),
    commonMistakes: state.mistakes,
    quiz: state.quiz,
    speakingPrompt: { question: state.speakingQuestion, sample: { id: state.sampleId, en: state.sampleEn, vi: state.sampleVi } },
  };
}

/** What the learner would see, from unsaved form data. Preview has no audio, so ids only need to be unique. */
function toPreview(state: FormState): GrammarLessonContent {
  return {
    title: state.title || "…",
    cefrLevel: state.cefrLevel as GrammarLessonContent["cefrLevel"],
    explanation: state.explanation,
    patterns: state.patterns.map((pattern, index) => ({
      id: `p${index}`, form: pattern.form || null, pattern: pattern.pattern, meaningVi: pattern.meaningVi,
      examples: pattern.examples.map((example, exampleIndex) => ({ id: `p${index}e${exampleIndex}`, en: example.en, vi: example.vi })),
    })),
    commonMistakes: state.mistakes.map((mistake) => ({ ...mistake, noteVi: mistake.noteVi || null })),
    quiz: state.quiz.map((question) => ({ ...question, explainVi: question.explainVi || null })),
    speakingPrompt: state.speakingQuestion.trim() || state.sampleEn.trim()
      ? { question: state.speakingQuestion, sample: { id: "sample", en: state.sampleEn, vi: state.sampleVi || null } }
      : null,
  };
}

/** Text input or textarea with a live counter; `maxLength` stops typing past the server limit. */
function Field({ label, value, max, onChange, error, multiline = false, required = false, lang }: {
  label: string; value: string; max: number; onChange: (value: string) => void; error?: ReactNode; multiline?: boolean; required?: boolean; lang?: string;
}) {
  const input = multiline
    ? <textarea value={value} maxLength={max} required={required} lang={lang} rows={3} onChange={(event) => onChange(event.target.value)} />
    : <input type="text" value={value} maxLength={max} required={required} lang={lang} onChange={(event) => onChange(event.target.value)} />;
  return (
    <label>
      <span className="admin-label-row">{label}<small className="admin-counter" data-full={value.length >= max ? "" : undefined}>{value.length}/{max}</small></span>
      {input}
      {error}
    </label>
  );
}

export function GrammarForm({ topics, item, usedBy = [] }: { topics: GeneralTopic[]; item?: GrammarItemRow; usedBy?: string[] }) {
  const t = useT();
  const router = useRouter();
  const notify = useToast();
  const editing = Boolean(item);
  const [state, setState] = useState(() => initialState(item));
  const [fields, setFields] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState(false);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setState((current) => ({ ...current, [key]: value }));
  const setPattern = (index: number, patch: Partial<PatternState>) =>
    set("patterns", state.patterns.map((pattern, at) => (at === index ? { ...pattern, ...patch } : pattern)));
  const setExample = (index: number, exampleIndex: number, patch: Partial<ExampleState>) =>
    setPattern(index, { examples: state.patterns[index].examples.map((example, at) => (at === exampleIndex ? { ...example, ...patch } : example)) });
  const setMistake = (index: number, patch: Partial<MistakeState>) =>
    set("mistakes", state.mistakes.map((mistake, at) => (at === index ? { ...mistake, ...patch } : mistake)));
  const setQuestion = (index: number, patch: Partial<QuizState>) =>
    set("quiz", state.quiz.map((question, at) => (at === index ? { ...question, ...patch } : question)));

  async function submit(event: FormEvent, publish: boolean) {
    event.preventDefault();
    setSaving(true);
    setFields({});
    const body = editing
      ? { ...toBody(state), expectedVersion: item!.version }
      : { ...toBody(state), slug: state.slug, status: publish ? "PUBLISHED" : "DRAFT" };
    try {
      const response = await fetch(editing ? `/api/admin/grammar/${item!.itemId}` : "/api/admin/grammar", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await response.json().catch(() => ({}))) as ApiError & { item?: GrammarItemRow };
      if (!response.ok || !payload.item) {
        setFields(payload.error?.details?.fields ?? {});
        notify("error", t.dynamic(payload.error?.message) ?? t("Không thể lưu bài ngữ pháp. Hãy thử lại."));
        return;
      }
      notify("success", editing ? t("Đã lưu bài “{0}”.", payload.item.title) : t("Đã thêm bài “{0}”.", payload.item.title));
      router.push(`/admin/grammar/${payload.item.itemId}`);
      router.refresh();
    } catch {
      notify("error", t("Không thể lưu bài ngữ pháp. Hãy thử lại."));
    } finally {
      setSaving(false);
    }
  }

  const error = (key: string) => (fields[key] ? <span className="admin-field-error">{t.dynamic(fields[key])}</span> : null);
  const removeButton = (label: string, onClick: () => void) => (
    <button type="button" className="admin-btn" data-variant="ghost" data-size="sm" onClick={onClick}><Trash2 aria-hidden />{label}</button>
  );

  return (
    <form className="admin-form admin-card" onSubmit={(event) => submit(event, false)}>
      {usedBy.length ? (
        <p className="admin-notice" data-tone="warning"><TriangleAlert aria-hidden />
          <span>{t("Bài này được dùng trong lộ trình: {0}. Sửa chỉ áp dụng cho lộ trình tạo sau; người đang học giữ bản cũ.", usedBy.join(", "))}</span>
        </p>
      ) : null}

      <div className="admin-form-grid">
        <Field label={t("Tiêu đề")} value={state.title} max={limits.title} required onChange={(value) => set("title", value)} error={error("title")} />
        {editing ? (
          <label>{t("Đường dẫn")}<input type="text" value={state.slug} readOnly aria-describedby="grammar-slug-hint" /><small id="grammar-slug-hint" className="admin-muted">{t("Không đổi được sau khi tạo.")}</small></label>
        ) : (
          <Field label={t("Đường dẫn (không đổi được sau khi tạo)")} value={state.slug} max={limits.slug} required onChange={(value) => set("slug", value.toLowerCase())} error={error("slug")} />
        )}
        <label>{t("CEFR")}
          <select value={state.cefrLevel} onChange={(event) => set("cefrLevel", event.target.value as FormState["cefrLevel"])}>
            {cefrLevels.map((level) => <option key={level} value={level}>{level}</option>)}
          </select>
          {error("cefrLevel")}
        </label>
        <label>{t("Chủ đề (không bắt buộc)")}
          <select value={state.topicId} onChange={(event) => set("topicId", event.target.value)}>
            <option value="">{t("Không gắn")}</option>
            {topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.name}{topic.isActive ? "" : ` (${t("đã ẩn")})`}</option>)}
          </select>
          {error("topicId")}
        </label>
      </div>

      <Field label={t("① Dùng khi nào")} value={state.explanation} max={limits.explanation} multiline onChange={(value) => set("explanation", value)} error={error("explanation")} />

      <fieldset className="admin-fieldset">
        <legend>{t("② Mẫu câu và ví dụ ({0}/{1})", state.patterns.length, limits.patterns.max)}</legend>
        {error("patterns")}
        {state.patterns.map((pattern, index) => (
          <div className="admin-fieldset-item" key={pattern.id ?? `new-${index}`}>
            <div className="admin-form-grid">
              <label>{t("Dạng câu")}
                <select value={pattern.form} onChange={(event) => setPattern(index, { form: event.target.value as PatternForm | "" })}>
                  <option value="">{t("Không ghi")}</option>
                  {patternForms.map((form) => <option key={form} value={form}>{t.dynamic(formLabels[form])}</option>)}
                </select>
              </label>
              <Field label={t("Mẫu câu")} lang="en" value={pattern.pattern} max={limits.pattern} required onChange={(value) => setPattern(index, { pattern: value })} error={error(`patterns.${index}.pattern`)} />
              <Field label={t("Nghĩa tiếng Việt")} value={pattern.meaningVi} max={limits.meaningVi} required onChange={(value) => setPattern(index, { meaningVi: value })} error={error(`patterns.${index}.meaningVi`)} />
            </div>
            {error(`patterns.${index}.examples`)}
            {pattern.examples.map((example, exampleIndex) => (
              <div className="admin-form-grid" key={example.id ?? `new-${exampleIndex}`}>
                <Field label={t("Ví dụ {0} (tiếng Anh)", exampleIndex + 1)} lang="en" value={example.en} max={limits.exampleEn} required onChange={(value) => setExample(index, exampleIndex, { en: value })} error={error(`patterns.${index}.examples.${exampleIndex}.en`)} />
                <Field label={t("Nghĩa của ví dụ")} value={example.vi} max={limits.exampleVi} required onChange={(value) => setExample(index, exampleIndex, { vi: value })} error={error(`patterns.${index}.examples.${exampleIndex}.vi`)} />
                {pattern.examples.length > 1 ? removeButton(t("Xóa ví dụ"), () => setPattern(index, { examples: pattern.examples.filter((_, at) => at !== exampleIndex) })) : null}
              </div>
            ))}
            <div className="admin-row">
              {pattern.examples.length < limits.examples.max ? (
                <button type="button" className="admin-btn" data-variant="ghost" data-size="sm" onClick={() => setPattern(index, { examples: [...pattern.examples, { en: "", vi: "" }] })}><Plus aria-hidden />{t("Thêm ví dụ")}</button>
              ) : null}
              {removeButton(t("Xóa mẫu câu"), () => set("patterns", state.patterns.filter((_, at) => at !== index)))}
            </div>
          </div>
        ))}
        {state.patterns.length < limits.patterns.max ? (
          <button type="button" className="admin-btn" data-variant="ghost" onClick={() => set("patterns", [...state.patterns, emptyPattern()])}><Plus aria-hidden />{t("Thêm mẫu câu")}</button>
        ) : null}
      </fieldset>

      <fieldset className="admin-fieldset">
        <legend>{t("⚠️ Dễ sai – không bắt buộc ({0}/{1})", state.mistakes.length, limits.mistakes)}</legend>
        {error("commonMistakes")}
        {state.mistakes.map((mistake, index) => (
          <div className="admin-form-grid admin-fieldset-item" key={index}>
            <Field label={t("Câu sai")} lang="en" value={mistake.wrong} max={limits.mistakeText} required onChange={(value) => setMistake(index, { wrong: value })} error={error(`commonMistakes.${index}.wrong`)} />
            <Field label={t("Câu đúng")} lang="en" value={mistake.correct} max={limits.mistakeText} required onChange={(value) => setMistake(index, { correct: value })} error={error(`commonMistakes.${index}.correct`)} />
            <Field label={t("Ghi chú (không bắt buộc)")} value={mistake.noteVi} max={limits.mistakeText} onChange={(value) => setMistake(index, { noteVi: value })} error={error(`commonMistakes.${index}.noteVi`)} />
            {removeButton(t("Xóa"), () => set("mistakes", state.mistakes.filter((_, at) => at !== index)))}
          </div>
        ))}
        {state.mistakes.length < limits.mistakes ? (
          <button type="button" className="admin-btn" data-variant="ghost" onClick={() => set("mistakes", [...state.mistakes, { wrong: "", correct: "", noteVi: "" }])}><Plus aria-hidden />{t("Thêm cặp câu")}</button>
        ) : null}
      </fieldset>

      <fieldset className="admin-fieldset">
        <legend>{t("✏️ Kiểm tra nhanh – không bắt buộc ({0}/{1})", state.quiz.length, limits.quiz)}</legend>
        <p className="admin-muted">{t("Người học tự kiểm tra trên trình duyệt; kết quả không được lưu và không ảnh hưởng lộ trình.")}</p>
        {error("quiz")}
        {state.quiz.map((question, index) => (
          <div className="admin-fieldset-item" key={index}>
            <Field label={t("Câu hỏi {0} (dùng ___ cho chỗ trống)", index + 1)} lang="en" value={question.prompt} max={limits.quizPrompt} required onChange={(value) => setQuestion(index, { prompt: value })} error={error(`quiz.${index}.prompt`)} />
            {error(`quiz.${index}.options`)}{error(`quiz.${index}.answerIndex`)}
            {question.options.map((option, optionIndex) => (
              <div className="admin-row" key={optionIndex}>
                <label className="admin-row" style={{ flex: "none" }}>
                  <input type="radio" name={`quiz-${index}-answer`} checked={question.answerIndex === optionIndex} onChange={() => setQuestion(index, { answerIndex: optionIndex })} />
                  {t("Đúng")}
                </label>
                <div style={{ flex: 1 }}>
                  <Field label={t("Lựa chọn {0}", optionIndex + 1)} lang="en" value={option} max={limits.quizOption} required
                    onChange={(value) => setQuestion(index, { options: question.options.map((entry, at) => (at === optionIndex ? value : entry)) })}
                    error={error(`quiz.${index}.options.${optionIndex}`)} />
                </div>
                {question.options.length > limits.quizOptions.min ? removeButton(t("Xóa"), () => setQuestion(index, {
                  options: question.options.filter((_, at) => at !== optionIndex),
                  answerIndex: question.answerIndex === optionIndex ? 0 : question.answerIndex > optionIndex ? question.answerIndex - 1 : question.answerIndex,
                })) : null}
              </div>
            ))}
            <div className="admin-row">
              {question.options.length < limits.quizOptions.max ? (
                <button type="button" className="admin-btn" data-variant="ghost" data-size="sm" onClick={() => setQuestion(index, { options: [...question.options, ""] })}><Plus aria-hidden />{t("Thêm lựa chọn")}</button>
              ) : null}
              {removeButton(t("Xóa câu hỏi"), () => set("quiz", state.quiz.filter((_, at) => at !== index)))}
            </div>
            <Field label={t("Giải thích đáp án (không bắt buộc)")} value={question.explainVi} max={limits.quizExplain} onChange={(value) => setQuestion(index, { explainVi: value })} error={error(`quiz.${index}.explainVi`)} />
          </div>
        ))}
        {state.quiz.length < limits.quiz ? (
          <button type="button" className="admin-btn" data-variant="ghost" onClick={() => set("quiz", [...state.quiz, emptyQuiz()])}><Plus aria-hidden />{t("Thêm câu hỏi")}</button>
        ) : null}
      </fieldset>

      <fieldset className="admin-fieldset">
        <legend>{t("🎤 Thử nói – không bắt buộc")}</legend>
        <p className="admin-muted">{t("Để trống cả ba ô nếu bài không có phần này.")}</p>
        <Field label={t("Câu hỏi gợi ý")} lang="en" value={state.speakingQuestion} max={limits.speakingQuestion} onChange={(value) => set("speakingQuestion", value)} error={error("speakingPrompt.question")} />
        <div className="admin-form-grid">
          <Field label={t("Câu trả lời mẫu")} lang="en" value={state.sampleEn} max={limits.speakingSample} multiline onChange={(value) => set("sampleEn", value)} error={error("speakingPrompt.sample.en")} />
          <Field label={t("Nghĩa câu mẫu (không bắt buộc)")} value={state.sampleVi} max={limits.speakingSample} multiline onChange={(value) => set("sampleVi", value)} error={error("speakingPrompt.sample.vi")} />
        </div>
      </fieldset>

      <Field label={t("Nhãn (không bắt buộc, cách nhau bằng dấu phẩy, tối đa {0})", limits.tags)} value={state.tags} max={limits.tags * (limits.tag + 2)} onChange={(value) => set("tags", value)} error={error("tags")} />

      <div className="admin-row">
        <button className="admin-btn" type="submit" disabled={saving}>{saving ? t("Đang lưu...") : editing ? t("Lưu thay đổi") : t("Lưu nháp")}</button>
        {editing ? null : (
          <button className="admin-btn" type="button" data-variant="ghost" disabled={saving} onClick={(event) => submit(event, true)}>{t("Lưu và xuất bản")}</button>
        )}
        <button className="admin-btn" type="button" data-variant="ghost" aria-expanded={preview} onClick={() => setPreview((value) => !value)}>
          {preview ? <EyeOff aria-hidden /> : <Eye aria-hidden />}{preview ? t("Ẩn xem trước") : t("Xem trước")}
        </button>
      </div>

      {preview ? (
        <section className="admin-card admin-grammar-preview" aria-label={t("Xem trước bài")}>
          <GrammarLesson lesson={toPreview(state)} />
        </section>
      ) : null}
    </form>
  );
}

# Grammar library: admin management (UC-07), learner lessons (UC-12) and roadmap grammar from the library

Status: code implemented 2026-11-15. `npm run check`, `npm test` and `npm run build` pass, apart from the test in the old `.worktrees/pronunciation-practice-mvp` copy that was already failing. Not done yet: applying the migration to Supabase, `npm run grammar:seed -- --publish`, `npm run learning-path:check`, the SQL integration test (Docker), the e2e flow and the browser checks under Verification. The report changes listed below are for the team to apply.

## Context

The graduation report (`docs/Báo cáo đồ án.pdf`) describes two use cases that the app does not have:

- **UC-07 Quản lý nội dung ngữ pháp**: an admin writes, publishes, hides and deletes grammar lessons, with audit.
- **UC-12 Học ngữ pháp**: a learner opens a list of grammar lessons, or opens one from a roadmap step, reads it and marks it "Đã học". When the lesson was opened from the roadmap, the matching roadmap activity is updated.

The report also specifies a `grammar_items` table (Bảng 54). None of this exists. Grammar today is only the hard-coded `GRAMMAR_TIP` patterns inside the six A1 roadmap steps (`src/modules/learning-path/catalog/a1-daily-communication.ts`).

The product owner fixed the design on 2026-11-15:

- A lesson fits about one screen and is not dense.
- Each sentence pattern shows its examples directly below it (English, Vietnamese meaning, TTS play button).
- Three optional sections: ⚠️ **Dễ sai** (wrong/right pairs), ✏️ **Kiểm tra nhanh** (2–3 self-check multiple-choice questions, instant right/wrong, nothing saved, no effect on the roadmap), and 🎤 **Thử nói** (a prompt plus a sample answer the learner can play, with no recording and no grading).
- "Đã học" never requires the quiz or the speaking prompt.
- The admin form limits lengths.
- **The roadmap's grammar comes from the library in this round** (option C). Each step's grammar activity points at a library lesson and is snapshotted when the roadmap is confirmed. The hard-coded patterns are removed from the catalog.

Design references (checked 2026-11-15): British Council LearnEnglish (examples first, Affirmative/Negative/Question table), Cambridge English Grammar Today "typical errors" (rule, correct sentence, "Not:" sentence), and Duolingo grammar tips (short tip). None of them has a speaking step, which is why 🎤 is included.

## Lesson shape

What the learner sees, top to bottom. The same `GrammarLesson` component is used on `/grammar/[slug]`, in a roadmap step and in the admin preview.

| Section | Required to publish | Limits |
|---|---|---|
| Title, CEFR badge | yes | title ≤ 80 chars |
| ① Dùng khi nào (`explanation`) | yes | ≤ 300 chars |
| ② Mẫu câu, each with its examples | yes | 1–4 patterns. Each pattern has an optional form label (Khẳng định / Phủ định / Câu hỏi), `pattern` ≤ 80, `meaning_vi` ≤ 120, and 1–2 examples with `en` ≤ 120 and `vi` ≤ 160 |
| ⚠️ Dễ sai | no | 0–3 items: `wrong` ≤ 120, `correct` ≤ 120, optional `note_vi` ≤ 120 |
| ✏️ Kiểm tra nhanh | no | 0–3 questions: `prompt` ≤ 160, 2–4 options each ≤ 60, one `answer_index`, optional `explain_vi` ≤ 160 |
| 🎤 Thử nói | no | `question` ≤ 160, `sample_en` ≤ 200, optional `sample_vi` ≤ 200 |
| Đã học button | — | Supplied by the page: the library button on `/grammar`, the roadmap acknowledge button in a step |

The ⚠️ and ✏️ sections are collapsed by default when they have more than one item, so a typical lesson stays near one screen at desktop width.

## Data (new migration `supabase/migrations/202611150001_grammar_library.sql`)

**`grammar_items`** follows report Bảng 54, with the changes listed under "Report changes":

| Column | Notes |
|---|---|
| `id uuid pk` | |
| `slug text unique not null` | Lowercase kebab. **Never changes after create.** The roadmap catalog refers to lessons by slug. |
| `topic_id uuid null` | References `topics(id)`. General topics only, checked in the RPC the way `admin_save_vocabulary_item` does. |
| `title`, `explanation` | Not null |
| `patterns jsonb not null` | `[{ id, form: 'AFFIRMATIVE'\|'NEGATIVE'\|'QUESTION'\|null, pattern, meaning_vi, examples: [{ id, en, vi }] }]`. Replaces the report's flat `examples`. |
| `common_mistakes jsonb not null default '[]'` | `[{ wrong, correct, note_vi }]` |
| `quiz jsonb not null default '[]'` | `[{ prompt, options[], answer_index, explain_vi }]` |
| `speaking_prompt jsonb null` | `{ question, sample: { id, en, vi } }` |
| `cefr_level text not null` | A1–C2 |
| `tags text[] not null default '{}'` | Kept because the report lists it. Optional in the form, at most 5 tags. |
| `status text not null default 'DRAFT'` | DRAFT, PUBLISHED or ARCHIVED, as in the report |
| `version int not null default 1` | Raised on every content save. Used as the optimistic-lock token and recorded in roadmap snapshots. |
| `created_by`, `updated_by`, `created_at`, `updated_at` | |

Every playable sentence (each example and the speaking sample) carries an `id` uuid inside the JSON. The server assigns ids to new sentences and keeps existing ids on save, so TTS can address one sentence.

**`grammar_progress`** is new; the report has no equivalent table. Columns: `user_id`, `grammar_item_id` (FK, `on delete restrict`), `item_version`, `learned_at`, with a unique key on `(user_id, grammar_item_id)`.

Both tables get RLS and have privileges revoked from `anon` and `authenticated`.

**RPCs.** Each one writes the audit row in the same transaction through `write_admin_audit`:

- `admin_save_grammar_item(p_actor, p_item_id, p_expected_version, p_fields)` creates or updates an item.
  - It re-checks required fields and the General topic.
  - It raises `VERSION_CONFLICT` on a stale version and `DUPLICATE_SLUG` on a taken slug.
  - It never updates `slug`.
  - Audit actions are `GRAMMAR_CREATE` and `GRAMMAR_UPDATE`.
- `admin_set_grammar_status(p_actor, p_item_id, p_status)`:
  - Allowed moves are DRAFT→PUBLISHED, PUBLISHED→ARCHIVED and ARCHIVED→PUBLISHED. A lesson never goes back to DRAFT.
  - Publishing re-checks the publish rules.
  - Audit action is `GRAMMAR_STATUS`.
- `admin_delete_grammar_item(p_actor, p_item_id)` deletes only a DRAFT item with no `grammar_progress` rows. Otherwise it raises `IN_USE`. Audit action is `GRAMMAR_DELETE`.
  - A DRAFT was never published, so no roadmap snapshot can refer to it.
- `admin_grammar_usage(p_item_id)` returns the learner count shown on the edit page.

## Admin (UC-07): reuse the vocabulary admin pattern

| Layer | New file | Model to follow |
|---|---|---|
| Input checks and limits | `src/modules/admin/grammar/input.ts` | `src/modules/admin/vocabulary/input.ts` (per-field `fields` errors, `msg()` copy) |
| Filters | `src/modules/admin/grammar/filters.ts` | `vocabulary/filters.ts` (q, status, cefr, topic, page) |
| Repository | `src/modules/admin/grammar/repository.ts` | `vocabulary/repository.ts` (`fromRpcError`; reuse `listGeneralTopics`) |
| API | `src/app/api/admin/grammar/route.ts`, `[id]/route.ts` (GET, PATCH, DELETE), `[id]/status/route.ts` | `api/admin/vocabulary/*`, every handler wrapped in `adminRequest` |
| Pages | `src/app/admin/grammar/page.tsx`, `new/page.tsx`, `[id]/page.tsx` | `app/admin/vocabulary/*` |
| UI | `src/components/admin/grammar-view.tsx`, `grammar-form.tsx`, `grammar-actions.tsx` | `vocabulary-view.tsx`, `vocabulary-form.tsx`, `vocabulary-actions.tsx`, `confirm-dialog.tsx`, `status-badge.tsx`, `use-admin-action.ts` |

- The form has repeatable rows for patterns, nested examples, mistakes and quiz questions. Each list has add and remove buttons, which disappear at the item limit. Text inputs show a live character counter.
- A **Xem trước** toggle renders `GrammarLesson` with the unsaved data. TTS is off in preview.
- **Roadmap usage notice.** The edit page lists the catalog steps that use the slug. The catalog is in code, so this is a lookup over `catalogUnits` and needs no database query. The notice reads:
  - on edit: "Bài này được dùng trong lộ trình: Bước '…'. Sửa chỉ áp dụng cho lộ trình tạo sau; người đang học giữ bản cũ."
  - on hide: the confirm dialog adds "Người học mới sẽ không nhận được bước này cho tới khi bài được xuất bản lại."
- Delete is offered only for DRAFT items.
- `AdminErrorCode` gains `IN_USE`. "Ngữ pháp" is added to the `admin-shell.tsx` nav after "Từ vựng".

## Learner library (UC-12)

- **`/grammar`** (`src/app/(learn)/grammar/page.tsx`) lists PUBLISHED lessons as cards showing title, CEFR badge, the first line of the explanation and a ✓ when learned. CEFR filter chips default to the learner's profile level, plus "Tất cả".
- **`/grammar/[slug]`** reads one PUBLISHED lesson. Unknown, draft and archived slugs return 404.
- **`GrammarLesson`** (`src/components/grammar/grammar-lesson.tsx`, styles in `src/components/grammar/grammar.css`):
  - Its props are the lesson snapshot, a `speak(sentenceId)` URL builder (or none in admin preview), and the "Đã học" slot.
  - ✏️ is client-only: choosing an option shows right/wrong and `explain_vi` immediately, and nothing is sent.
  - 🎤 hides the sample text until the learner taps "Xem câu mẫu".
- **Đã học** in the library calls `POST /api/grammar/items/[id]/learned`. The handler:
  - checks the user and that the item is PUBLISHED;
  - inserts into `grammar_progress` with `on conflict do nothing`, so a replay returns the existing row.

  It gives no XP, no streak and no roadmap change. Practising freely never completes a roadmap activity (report §3.4.3).
- **Module** `src/modules/grammar/` holds `types.ts` (lesson JSON types, parsing and the snapshot shape shared with admin and the roadmap) and `repository.ts` (published reads, progress).
- **TTS**: add two kinds to `ttsKinds` in `src/modules/tts/sources.ts` and to `src/components/audio/tts-client.ts`. Both use `questionSpeech` and `cacheable: true`, since this is fixed bank text.
  - `grammar` (`session=<grammarItemId>&item=<sentenceId>`) reads the sentence from a PUBLISHED item for a signed-in user.
  - `grammar-step` (`session=<stepId>&item=<sentenceId>`) reads the sentence from the learner's own roadmap step snapshot. It reuses the ownership check of `ownedStep` in `src/modules/learning-path/repository.ts`, so a step never plays text from the live bank.
- **Navigation**:
  - Add `{ section: "grammar", href: "/grammar", label: "Ngữ pháp" }` after "Từ vựng" in `src/components/app-shell/nav-model.ts`.
  - Add `"/grammar/:path*"` to the `middleware.ts` matcher.
  - The phone bottom bar gets one more tab. Keep the existing CSS and only check that the bar still renders.
- All learner copy is written as `t("…")` with English text in `src/i18n/en.ts`.

## Roadmap grammar from the library (this round)

**Catalog.** In `src/modules/learning-path/catalog/types.ts`, `GrammarTipActivity` becomes:

- in the catalog (code): `source: { kind: "GRAMMAR_ITEM"; slug: string }` with no `preview`;
- in a stored step snapshot: the same `source`, plus `preview: { lesson: GrammarLessonSnapshot }`. The snapshot holds `itemId`, `slug`, `version`, `title`, `cefrLevel`, `explanation`, `patterns`, `commonMistakes`, `quiz` and `speakingPrompt`;
- legacy snapshots keep `source: { kind: "INLINE" }` and `preview: { patterns }`. This shape is read-only, so roadmaps confirmed before this change still render.

In `a1-daily-communication.ts`, the `patterns` input is replaced by a `grammarSlug` per unit, for example `a1-greetings`, `a1-introduce-yourself`, `a1-family`, `a1-daily-routine`, `a1-food-drink` and `a1-free-time`. The six pattern lists move into the seed content.

**Versioning.**

- The GRAMMAR activity `version` goes from 1 to 2, because what must be learned changed (spec rule in `catalog/types.ts`). Old completions stay attached to v1 on old roadmaps, and new roadmaps ask for "Đã học" again.
- Bump `catalogVersion` to `2026-11-15.1`.
- Unit versions and prerequisites do not change.
- Later admin edits do **not** raise the activity version. A learner who already finished the activity keeps it DONE. Each step snapshot records the lesson `version` it was taken from, for traceability.

**Availability.** `loadSpeakingAvailability` becomes `loadSourceAvailability` in `repository.ts`:

- It reads the speaking questions as now, plus all PUBLISHED `grammar_items` for the catalog's slugs, in one pass.
- A unit whose grammar slug is not PUBLISHED is reported as a gap ("grammar source unavailable") and dropped, exactly like a missing speaking question.
- `selectRoadmapUnits` keeps its predicate parameter; only the predicate changes.
- `previewRoadmap` and `confirmRoadmap` both use it.

**Snapshot at confirm.**

- A new pure function `buildStepSnapshots(selectedUnits, lessonsBySlug)` (new file `src/modules/learning-path/snapshot.ts`) puts the published lesson into each GRAMMAR activity's `preview.lesson`.
- `confirmRoadmap` passes it the same lessons that the availability check read, so a lesson hidden in between cannot slip in.
- `scripts/seed-learning-path-demo.ts` uses the same function. Its `() => true` predicate is replaced by real availability, or by loading the lessons.

**Step page.** In `src/components/learning-path/step-detail.tsx`:

- A GRAMMAR activity with `preview.lesson` renders `GrammarLesson` from the snapshot, with `grammar-step` TTS and the existing `AcknowledgeButton` in the "Đã học" slot.
- A legacy activity renders the current list.
- The label in `labels.ts` changes from "Mẫu câu" / "Xem mẫu câu" to "Ngữ pháp" / "Học bài ngữ pháp".

**Acknowledge.** `acknowledgeActivity` keeps writing `roadmap_activity_progress`. For a GRAMMAR activity with `preview.lesson`, it also upserts `grammar_progress` for the snapshot's `itemId` with `on conflict do nothing`. A lesson learned in the roadmap therefore shows ✓ in the library. The reverse does not hold.

**Review.** The GRAMMAR tag already maps to the step's GRAMMAR activity (`reviewMap`, `review.ts`). The review link (`stepHref(stepId, activityId)` in `current-step-card.tsx`) therefore opens the step at that activity, which now shows the full lesson. No code change is needed beyond the label.

**Deploy order.** The seed lessons must be PUBLISHED before the new catalog is live. Otherwise every A1 unit is a gap and the roadmap shows NO_CONTENT. `npm run learning-path:check` (`scripts/learning-path-check.ts`) gains a check that every catalog grammar slug is PUBLISHED.

## Seed content

Source decision: **the team writes original content, drafted with an LLM and reviewed by hand.** Crawling British Council or Cambridge would copy copyrighted text.

- `scripts/grammar/seed.json` holds 10 lessons:
  - the 6 roadmap lessons above, expanded from the current hard-coded patterns;
  - 4 core lessons: động từ *to be*, thì hiện tại đơn, *can/can't*, *there is/there are*.
- `scripts/grammar/seed.ts` (`npm run grammar:seed [-- --publish]`) validates each lesson with the same `input.ts` rules and calls `admin_save_grammar_item` with a null actor (CLI, as for `admin:grant`). It then calls `admin_set_grammar_status` when `--publish` is given, and skips slugs that already exist.

## Self-check quiz vs. the "no auto-graded exercises" rule

The learning-path spec says "Hệ thống bài tập ngữ pháp có chấm tự động" is out of scope (`docs/specs/dac-ta-trang-lo-trinh-hoc-mvp-v1.1.md:33`, same line in `learning-path-mvp-v1.1.md`). Its reasoning is about not building a graded exercise system that feeds progress.

The ✏️ quiz does not conflict with it:

- the answer key is written by an admin;
- the check runs only in the browser;
- nothing is sent or stored;
- it does not affect "Đã học", roadmap completion, XP or CEFR.

The VOCAB practice already checks answers, even on the server.

Proposed wording for both spec copies, replacing line 33:

> Hệ thống bài tập ngữ pháp có **chấm điểm, lưu kết quả hoặc dùng kết quả để hoàn thành/mở khóa bước**. (Trang bài ngữ pháp được phép có 2–3 câu trắc nghiệm *tự kiểm tra*: đáp án do quản trị viên biên soạn, phản hồi đúng/sai hiển thị ngay trên trình duyệt, không gửi về máy chủ, không lưu, không ảnh hưởng lộ trình, XP hay CEFR.)

Both spec copies also need these updates:

- §3.2: GRAMMAR_TIP content comes from a published library lesson, referenced by slug and snapshotted at confirm.
- §6.2a: a unit is publishable only if its grammar lesson is PUBLISHED.
- `docs/architecture/learning-path.md`: the same two points.

## Report changes (numbers refer to the PDF)

`docs/bao-cao-tot-nghiep.tex` is **not** the source of this PDF; its UC-07 is a different use case. The team must apply these edits in whatever file the PDF is built from.

1. **Bảng 54 `grammar_items`**:
   - add `slug` (UQ, immutable);
   - replace `examples` with `patterns` (patterns with nested examples);
   - add `common_mistakes`, `quiz` and `speaking_prompt`;
   - describe `version` as the optimistic-lock token, also recorded in roadmap snapshots;
   - state the length limits.
2. **New table `grammar_progress`**, after Bảng 54.
3. **UC-07 (Bảng 12)**:
   - the new fields and limits;
   - the publish rules;
   - an alternate flow "Xem trước bài";
   - the slug cannot change;
   - hiding a lesson used by the roadmap removes that step from new roadmaps only.
4. **UC-12 (Bảng 17)**:
   - patterns with examples and a play button;
   - optional "Làm kiểm tra nhanh (tự kiểm tra, không lưu)" and "Thử nói với câu hỏi gợi ý và nghe câu mẫu";
   - "Đã học" does not require them;
   - an alternate flow for TTS failure;
   - when opened from a roadmap step, the content is the step's snapshot and "Đã học" also completes the step activity.
5. **§3.4.1 and §3.4.2**: the "mẫu câu/ngữ pháp ngắn" of a step is a library lesson chosen by the catalog and snapshotted when the roadmap is confirmed. A step whose lesson is not published is not offered.
6. **§3.4.3 or §3.6**: the self-check quiz sentence (same wording as the spec change).
7. **UC-13 (Bảng 18)**:
   - step 6: for the grammar activity, the system shows the snapshotted lesson;
   - alternate flow 3a: an unpublished lesson is a content gap.
8. **Bảng 58 (`learning_paths`)**: `steps_snapshot` also contains the grammar lesson snapshot. This table already differs from the code (`learner_roadmaps` / `learner_roadmap_steps`).
9. **Bảng 62 (API)**: add `GET /api/tts?kind=grammar|grammar-step` and `POST /api/grammar/items/:id/learned`, plus the admin grammar endpoints if admin APIs are listed. Bảng 62 also still shows old TTS paths; the code uses one `GET /api/tts`.
10. **§4.6.7, §4.6.12 and §4.4** are empty. Draw the UC-07 and UC-12 sequence diagrams and include `GrammarItem` and `GrammarProgress` in the class diagram.
11. **§5.1.6 and §5.2**: add screenshots and test cases once the feature is built.

## Steps

1. Copy this plan into `docs/plans/` and the README. Write the migration, then `src/modules/grammar/types.ts` and the admin `input.ts`. Verify with `input.test.ts` (limits, required fields, sentence id assignment, publish rules) and a migration test (version conflict, slug never updated, no move back to DRAFT, delete only DRAFT and unused, audit in every RPC).
2. Admin API, pages, form, preview and the roadmap usage notice. Verify with route tests using a fake Supabase client (401/403, `VERSION_CONFLICT`→409, `IN_USE`→409) and a browser check.
3. Learner library: module, `/grammar` pages, `GrammarLesson`, the learned route, the `grammar` TTS kind, nav and middleware. Verify with component tests (quiz feedback with no fetch, sample hidden until revealed, learned button), a `sources.test.ts` case (draft item → null) and a route test (replay returns the same row).
4. Seed script and the 10 lessons. Verify with `npm run grammar:seed -- --publish` on the dev database and by reading every lesson at desktop width.
5. Roadmap: catalog types and slugs, activity v2, `catalogVersion`, `loadSourceAvailability`, `snapshot.ts`, the step page (new and legacy shapes), the `grammar-step` TTS kind, `grammar_progress` on acknowledge, `learning-path:check` and the demo seed script.
   - Update the existing tests: `catalog.test.ts`, `select-units.test.ts`, `repository.test.ts`, `progress.test.ts`, `learning-path-views.test.tsx` and `e2e/learning-path.e2e.ts` (TC-05, TC-12).
   - Add tests: an unpublished slug → gap; the snapshot contains the lesson and its version; a legacy INLINE step still renders; acknowledge writes both progress rows exactly once.
6. Docs: a new `docs/architecture/grammar.md`, `docs/architecture/admin.md`, `docs/architecture/learning-path.md`, `docs/README.md`, the spec wording in both copies, and `en.ts`.

## Verification

- `npm run check`, `npm test`, `npm run build` and `npm run learning-path:check` must pass. Also run `V2_SQL_TEST=1` for `src/modules/learning-path/sql.integration.test.ts` if Docker is available.
- In `npm run dev`, as admin:
  - create a lesson and hit each limit;
  - try to publish while incomplete, which must be refused;
  - publish, then edit in two tabs, which must give a version conflict;
  - hide, then delete a draft;
  - try to delete a learned item, which must be refused;
  - check the roadmap notice on `a1-greetings`;
  - check `/admin/audit`.
- As a learner in the library:
  - only published lessons are listed;
  - TTS plays examples and the sample answer;
  - the quiz makes no network call (DevTools);
  - "Đã học" shows ✓ after a reload;
  - a draft slug returns 404.
- As a new learner on the roadmap:
  - confirm a roadmap;
  - a step shows the full lesson with working TTS;
  - "Mình đã học xong" completes the activity and shows ✓ in `/grammar`;
  - edit the lesson as admin, and the step still shows the old snapshot;
  - archive one roadmap lesson, and a new roadmap preview reports that step as a gap;
  - an old roadmap with an INLINE snapshot still renders.
- Desktop-width check that a seeded lesson fits about one screen.

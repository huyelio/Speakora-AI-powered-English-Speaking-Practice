# Learning Path (Lộ trình học) MVP — Plan

Status: implemented 2026-11-05 and verified on the live project 2026-11-07 (see "Implementation notes" at the end). Spec: [learning-path-mvp-v1.1.md](../specs/learning-path-mvp-v1.1.md) (section numbers § below refer to it).

## Context

Speakora already has separate vocabulary, pronunciation, topic speaking, AI roleplay and assessment modules, but no ordering layer. The spec asks for a "Lộ trình học" page that arranges existing lessons into Steps 1..N (VOCAB, GRAMMAR_TIP, SPEAKING required; PRONUNCIATION, ROLEPLAY optional), tracks progress, and suggests today's work. It must not rebuild flashcards, pronunciation, speaking, grading or the worker. This plan is a lighter MVP than the spec, keeping every invariant the user listed as non-negotiable.

## 1. Audit results (spec §2.1 vs repo)

Confirmed: no roadmap / learning_path / lesson / today-plan code, routes or migrations exist. `chooseNextLesson` (`src/modules/dashboard/next-lesson.ts`) + `next-lesson-card.tsx` ("Bài nên học hôm nay") is the only related feature.

| Spec says | Repo reality | Impact |
|---|---|---|
| profile `learningPurposes` | `learningPurposes?: string[]` exists, but values are Vietnamese labels from `learningGoals` (`"Giao tiếp"`, `"Du lịch"`…) in `src/modules/profile/types.ts:7` | Adapter `"Giao tiếp"` → `DAILY_COMMUNICATION` (§6.2a) |
| `levelSource` `self_declared` | `"SELF_REPORTED" \| "QUICK_CHECK" \| null`; `currentLevel` is CEFR (nullable); legacy `level` is BEGINNER/INTERMEDIATE/ADVANCED | Use repo names; default content level = `currentLevel ?? "A1"`; never map BEGINNER→A1 |
| `dailyGoalMinutes` 5/10/15/20/30 | Matches (`learning_goals.daily_goal_minutes`, default 10 in `profile/repository.ts:42`) | Default 15 only when missing |
| General session "by topic/count" | `POST /api/practice/sessions` body `{topicId, questionCount}`; server picks questions in Node (`selectGeneralQuestions`, unseen-first, **no level filter**), then RPC `create_general_practice_session(p_user_id, p_topic_id, p_question_ids uuid[], p_session_kind)` (`202610110001_onboarding_quick_check.sql:117`) | RPC **already accepts explicit question IDs** → wrap it, don't modify it |
| Session creation idempotency | **None** on General creation (no key, no unique) | Roadmap launch adds its own `requestId` idempotency; free practice unchanged |
| Questions "per set" | All questions in a session must share **one topic** (RPC check). Stable key is `questions.code` (UUIDs are DB-generated) | Catalog stores `topicSlug` + `questionCodes`, resolved server-side |
| Session statuses | `IN_PROGRESS → PROCESSING → COMPLETED \| FAILED` (no CREATED); COMPLETED set only after `session_assessments` upsert (`worker/index.ts:200`) | §7.5 check = COMPLETED + GENERAL assessment row + all answers transcribed + code set match |
| `recommendation_tags` | No column; lives in `session_assessments.raw_output->'recommendation_tags'` (string[]). Skill tags: FLUENCY, COHERENCE, VOCABULARY, GRAMMAR; + 15 topic tags (`general-schema.ts:3-23`) | Read JSON path; only skill tags map to reviews |
| Result route 202 | `/result` returns 202 while no assessment | Not used for sync (as spec says) |
| `src/app/(learn)/vocabulary/`, `pronunciation/` | Vocabulary: `/vocabulary/topics/{slug}` (no URL for a specific word set; sessions created by POST with topicId). Pronunciation: **no index page** (`/pronunciation` → `/vocabulary`); sessions started from the vocabulary topic page | VOCAB = inline preview + optional link to topic page; PRONUNCIATION = link only, untracked |
| Conversation | `/conversation/session?scenario=<key>`; 10 scenarios, BEGINNER ones: airplane-chat, ordering-at-a-cafe, hotel-check-in, party-meeting, first-day-at-work | ROLEPLAY links only where they fit; untracked |
| Practice page | `/practice/[sessionId]`, result shown inline | Add optional "Quay lại lộ trình" when the session has a launch |
| Tooling | No zod, no `@/` alias, no Playwright, no vitest config, no demo-user seed; errors `{ error, code }` pattern in `vocabulary-learning/http.ts` | Hand-written validation; add Playwright; new seed script |
| Middleware | `/conversation`, `/leaderboard` not in matcher, protected by `(learn)/layout.tsx` | Add `/learning-path` to matcher + `protectedPaths` for consistency |

## 2. Verdicts on the 4 simplifications

1. **Preview without token — Agree.** Preview is a pure read (`POST /preview` computes, writes nothing). Confirm sends the settings + `requestId` and the server recomputes from scratch inside the confirm call. The catalog only changes on deploy, so drift between preview and confirm is negligible. The confirm response returns the steps actually saved. Kept: idempotency by `UNIQUE(user_id, request_id)` checked **first** (TC-30), `expectedRevision` when replacing an ACTIVE roadmap. Dropped: `PREVIEW_EXPIRED`, `CATALOG_CHANGED`, DRAFT rows.
2. **TodayPlan computed on GET — Agree, with one rule for stability.** It is a pure function of (assigned step snapshots, completions, launch/session states, review candidates, `minutesPerDay`, local date). To keep done items visible during the day (§6.3), completions whose `completed_at` falls on today's local date (profile timezone) are shown as done items and their minutes are subtracted from the budget. Same data → same list; tie-breaks by step order, activity order, activity id. No table and no write on GET.
3. **Stateless review suggestions — Agree.** Derived from the **latest assessed roadmap-launched session** per SPEAKING activity: if its skill tags hit the unit's `reviewMap`, suggest the mapped activity. A newer launched session without the tag clears it, so no DONE/DISMISSED state is needed. Free-practice sessions are ignored (consistent with "free practice doesn't count"). Max 1 review in Today. No dismiss button in this round.
4. **Catalog in repo — Agree, as a versioned TypeScript module (not JSON).** Same convention as `conversation/scenario.ts`: typed constants + hand-written `validateCatalog()` + tests, which gives compile-time checks without zod. Assigned steps still store a full **snapshot** of the unit in the DB (session-snapshot invariant, §7.6). A `learning-path:check` script validates catalog references against the live DB.

## 3. Schema — `supabase/migrations/202611050001_learning_path.sql`

All tables RLS on, `revoke all from anon, authenticated`; all RPCs `security definer`, `set search_path = public`, execute granted to `service_role` only (same pattern as `202611040008`).

**`learner_roadmaps`**: `id uuid pk`, `user_id → auth.users on delete cascade`, `goal_code text check in ('DAILY_COMMUNICATION')` (extendable), `content_level text check in A1..C2`, `minutes_per_day int check in (5,10,15,20,30)`, `catalog_version text`, `status text check in ('ACTIVE','ARCHIVED')`, `revision int default 1`, `request_id uuid not null`, `request_hash text not null`, `created_at`, `updated_at`, `archived_at null` (check `archived_at` null ⇔ ACTIVE).
- `create unique index … on learner_roadmaps(user_id) where status = 'ACTIVE'` (**one ACTIVE per user**)
- `unique(user_id, request_id)`

**`learner_roadmap_steps`**: `id`, `roadmap_id → learner_roadmaps on delete cascade`, `unit_id text`, `unit_version int`, `order_index int`, `selection_reason text check in ('GOAL_MATCH','CORE_FOUNDATION')`, `snapshot jsonb not null` (title, objective, activities with id/version/type/required/minutes/preview/source). `unique(roadmap_id, unit_id)`, `unique(roadmap_id, order_index)`.

**`roadmap_launches`**: `id`, `user_id`, `roadmap_id`, `step_id → learner_roadmap_steps`, `activity_id text`, `activity_version int`, `purpose text check in ('INITIAL','REPEAT')`, `source_kind text check = 'GENERAL_PRACTICE'`, `practice_session_id uuid not null unique → practice_sessions on delete cascade`, `question_codes text[] not null`, `request_id uuid`, `request_hash text`, `created_at`. `unique(user_id, request_id)`. Index `(roadmap_id, activity_id, created_at desc)`. No PENDING state: launch and session are created in **one transaction**, so a failure leaves neither (spec allows this; TC-31 simplified).

**`roadmap_activity_progress`** (stores DONE only; NOT_STARTED/IN_PROGRESS are derived): `id`, `user_id`, `activity_id text`, `activity_version int`, `activity_type text`, `completion_source text check in ('ACKNOWLEDGED','SOURCE_SESSION')`, `source_kind text null`, `source_session_id uuid null → practice_sessions on delete set null`, `completed_at`. **`unique(user_id, activity_id, activity_version)`**; partial `unique(source_kind, source_session_id) where source_session_id is not null` (one session completes one activity); check `completion_source='ACKNOWLEDGED'` ⇔ `activity_type in ('VOCAB','GRAMMAR_TIP')` and source null; `SOURCE_SESSION` ⇔ type `SPEAKING` and source not null.

**RPCs**
- `confirm_learner_roadmap(p_user_id, p_request_id, p_request_hash, p_goal_code, p_content_level, p_minutes, p_catalog_version, p_steps jsonb, p_expected_revision int null) → jsonb {roadmap_id, revision, replayed}`
  1. Replay: row with `(user_id, request_id)` → same hash returns it (`replayed=true`), else `REQUEST_CONFLICT`.
  2. `select … for update` the user's ACTIVE roadmap. If one exists: `p_expected_revision` must equal its revision, else `CONFLICT_REVISION`; then archive it.
  3. `jsonb_array_length(p_steps) >= 3` else `NO_CONTENT`; insert roadmap + steps.
  4. A concurrent race hits the partial unique index; the repository maps `23505` to a replay lookup, then `CONFLICT_REVISION`.
- `update_roadmap_minutes(p_user_id, p_roadmap_id, p_minutes, p_expected_revision) → jsonb {revision}`: owner + ACTIVE + revision check, `revision = revision + 1`. Steps untouched (§7.7).
- `create_roadmap_practice_session(p_user_id, p_roadmap_id, p_step_id, p_activity_id, p_request_id, p_request_hash, p_repeat boolean) → table(launch_id, session_id, replayed, resumed)`
  1. Lock the roadmap row (`for update`): must belong to the user and be ACTIVE (`ROADMAP_NOT_ACTIVE` otherwise), which serialises double clicks.
  2. Replay by `(user_id, request_id)`: same hash returns the existing launch, different hash raises `REQUEST_CONFLICT`.
  3. Find the activity in `steps.snapshot->'activities'`. It must be type SPEAKING, else `INVALID_ACTIVITY_TYPE`; missing raises `NOT_FOUND`.
  4. If `not p_repeat` and the latest launch for this activity is bound to a session still `IN_PROGRESS`, return it (`resumed=true`, §7.5.5).
  5. Resolve the GENERAL topic by slug and the question IDs by `code` in snapshot order. Missing, inactive or a count mismatch raises `SOURCE_UNAVAILABLE`.
  6. `select * from create_general_practice_session(p_user_id, topic_id, ids)`. Unchanged RPC, same transaction, so the snapshot is written by existing code.
  7. Insert the launch with `question_codes`.
- `sync_roadmap_completions(p_user_id) → integer` (rows inserted): insert into progress from launches joined to `practice_sessions` where `s.user_id = p_user_id`, `mode='GENERAL'`, `session_kind is null`, `status='COMPLETED'`, a `session_assessments` row with `assessment_mode='GENERAL'` exists, every `session_question` has a TRANSCRIBED answer with a transcript, and `array_agg(prompt_snapshot->>'code' order by sequence_no) = l.question_codes`. Uses `on conflict do nothing`, so it is idempotent across retries and devices.

Acknowledge needs no RPC: the repository verifies the activity is in the user's ACTIVE roadmap snapshot and is VOCAB/GRAMMAR_TIP, then `upsert(..., { ignoreDuplicates: true })`.

## 4. API (route handlers under `src/app/api/learning-path/`, thin → `src/modules/learning-path/`)

All require `getRequestUser()` (locked users → 401). Response errors are `{ error: <vi message>, code }` via a local `roadmapRequest()` helper modelled on `vocabulary-learning/http.ts`. Success responses use `Cache-Control: no-store`, `runtime="nodejs"`, `dynamic="force-dynamic"`.

| Route | Input | Output |
|---|---|---|
| `POST /preview` | `{goalCode, contentLevel, minutesPerDay}` | `{pageState:"READY"\|"NO_CONTENT", steps:[{unitId, title, objective, reason, activityTypes, estimatedMinutes}], availableChoices}` (no write) |
| `POST /confirm` | `{goalCode, contentLevel, minutesPerDay, requestId, expectedRevision?}` | `{roadmapId, revision, replayed}` |
| `PATCH /settings` | `{minutesPerDay, expectedRevision}` | `{revision}` (goal/level change goes through preview + confirm) |
| `POST /activities/[activityId]/acknowledge` | `{stepId}` | `{status:"DONE"}` (idempotent) |
| `POST /activities/[activityId]/launch` | `{stepId, requestId, repeat?}` | `{launchId, sessionId, nextUrl:"/practice/<id>", resumed, replayed}` |
| `POST /sync` | — | `{updated:number}` |

Reads (overview, step detail, dashboard card) are server components calling `getLearningPathOverview(userId)` / `getLearningPathStep(userId, stepId)` directly. These are read-only, so no GET API is needed.

Error codes: `UNAUTHENTICATED` 401; `INVALID_INPUT`, `INVALID_ACTIVITY_TYPE` 400; `NOT_FOUND` 404 (including other owners' rows); `NO_CONTENT`, `SOURCE_UNAVAILABLE`, `ROADMAP_NOT_ACTIVE`, `CONFLICT_REVISION`, `REQUEST_CONFLICT` 409; `INTERNAL_ERROR` 500.

## 5. Module layout (`src/modules/learning-path/`)

- `catalog/types.ts`, `catalog/a1-daily-communication.ts`, `catalog/index.ts` (`catalogVersion`, `catalogUnits`), `catalog/validate.ts` (publish rules §6.2a: VOCAB + GRAMMAR_TIP + exactly one required SPEAKING, ids/versions, positive minutes, 3 codes in one topic, prereqs exist and are acyclic)
- Pure functions, each with a `*.test.ts`:
  - `select-units.ts`: `buildRoadmapSelection(catalog, {goalCode, contentLevel}, availableSources)` → `READY` + ordered steps, or `NO_CONTENT` + gaps. Covers LP-01..07: published + resolvable SPEAKING, exact level, goal or CORE, prerequisite closure at the same level, drop missing/cyclic units and log gaps, Kahn topological sort with tie-break `orderIndex` then `unitId`, threshold of 3 unique units.
  - `step-status.ts`: `deriveActivityStatus` (DONE / IN_PROGRESS / NOT_STARTED, plus `assessmentStatus` from the latest launch session: IN_PROGRESS → null "đang làm"; PROCESSING → WAITING_ASSESSMENT; FAILED → ASSESSMENT_FAILED; COMPLETED → ASSESSMENT_AVAILABLE) and `deriveStepStatus`, `currentStep`, `pageState` (EMPTY / NO_CONTENT / READY / ALL_STEPS_DONE).
  - `today-plan.ts`: `buildTodayPlan({steps, statuses, reviews, minutesPerDay, doneToday})`. Priority: review (max 1), then the IN_PROGRESS step in order, then the next step. Max 4 items. Never split SPEAKING. If nothing fits, return `[]` + `reason` + the shortest activity.
  - `review.ts`: `deriveReviewSuggestions(launchedSessions, steps)`. Only skill tags map, through each unit's `reviewMap` (VOCABULARY → VOCAB, GRAMMAR → GRAMMAR_TIP, FLUENCY/COHERENCE → SPEAKING). Topic tags are ignored.
  - `goals.ts`: profile goal label ↔ `goalCode`. `local-date.ts`: reuse an existing timezone/day helper if one exists in `progress/`/`dashboard/`, else a small `Intl` one.
- `repository.ts` (admin client; every query filtered by `user_id`), `errors.ts`, `http.ts`, `types.ts` (DTOs per §9.1).

## 6. UI

- Nav: add `learning-path` to `NavSection`, `navItems`, `sectionPrefixes` (`src/components/app-shell/nav-model.ts`), icon `Route` (lucide) in `navigation.tsx`, label `"Lộ trình học"` in `en.ts`.
- `src/app/(learn)/learning-path/page.tsx`: EMPTY state renders `<RoadmapSetup>` (level select defaulting to `currentLevel ?? A1`, only goals that have content, minutes defaulting to the profile value else 15, preview list, Tạo lộ trình). Otherwise `<RoadmapOverview>`: header (goal · "Nội dung A1" · phút/ngày · Điều chỉnh), Hôm nay học gì?, Bước đang học, step list with statuses, Ôn tập đề xuất, progress `x/6 bước hoàn thành hoạt động bắt buộc`, ALL_STEPS_DONE state.
- `learning-path/steps/[stepId]/page.tsx`: objective, activity cards. VOCAB/GRAMMAR_TIP have inline preview + "Đã học". SPEAKING has Luyện / Tiếp tục / Xem phản hồi (`/practice/<id>`) / Luyện lại (repeat) and the assessment state. PRONUNCIATION links to `/vocabulary/topics/{slug}` with "không tính vào tiến độ". ROLEPLAY links to `/conversation/session?scenario=`.
- `learning-path/settings/page.tsx`: minutes change (PATCH), goal/level change (preview → confirm with `expectedRevision`); handles CONFLICT_REVISION by reloading.
- `src/components/learning-path/`: `roadmap-setup.tsx`, `roadmap-overview.tsx`, `today-plan.tsx`, `step-list.tsx`, `activity-card.tsx`, `progress-sync.tsx` (client: POST `/sync` on mount, `router.refresh()` if `updated > 0`), `learning-path.css` using `a5-panel`/`a5-section`/`a5-badge`.
- Dashboard: `src/components/dashboard/roadmap-today-card.tsx`. **Has ACTIVE roadmap**: it replaces `next-lesson-card` (today items + link to `/learning-path`). **No roadmap**: keep `next-lesson-card` and add a small "Tạo lộ trình" CTA. Data from `getLearningPathOverview` added to the `Promise.all` in `dashboard/page.tsx`, read-only.
- `/practice/[sessionId]/page.tsx`: look up the launch by session id (owner-checked) and pass an optional `returnHref="/learning-path/steps/<id>"` to `PracticeSession`, which renders "Quay lại lộ trình" next to the result. Free sessions are unchanged.
- `middleware.ts` + `auth-middleware.ts` `protectedPaths`: add `/learning-path`.
- Copy: Vietnamese keys + English in `src/i18n/en.ts`. Catalog strings use `msg()` + `t.dynamic()`. Never "Đạt A1" / "Thông thạo"; use "Hoàn thành bước học" and "Nội dung tham chiếu A1".

## 7. Catalog file and content to author

```ts
// src/modules/learning-path/catalog/types.ts
type GoalCode = "DAILY_COMMUNICATION" | "CORE";
type CatalogActivity =
  | { type: "VOCAB"; id; version; title; orderIndex; estimatedMinutes; required: true;
      preview: { words: { en: string; vi: string; example?: string }[] }; source: { kind: "INLINE"; vocabularyTopicSlug?: string } }
  | { type: "GRAMMAR_TIP"; …; required: true; preview: { patterns: { pattern: string; vi: string; examples: string[] }[] }; source: { kind: "INLINE" } }
  | { type: "SPEAKING"; …; required: true; source: { kind: "GENERAL_PRACTICE"; topicSlug: string; questionCodes: string[] } }
  | { type: "PRONUNCIATION"; …; required: false; preview: { words: string[] }; source: { kind: "VOCAB_TOPIC_LINK"; topicSlug: string } }
  | { type: "ROLEPLAY"; …; required: false; source: { kind: "CONVERSATION_SCENARIO"; scenarioKey: string } };
type CatalogUnit = { id; version; status: "PUBLISHED" | "DRAFT"; goalCodes: GoalCode[]; contentLevel: CefrLevel;
  title; objective; orderIndex; prerequisites: { unitId: string; unitVersion: number }[];
  activities: CatalogActivity[]; reviewMap: Partial<Record<"VOCABULARY"|"GRAMMAR"|"FLUENCY"|"COHERENCE", string /*activityId*/>> };
export const catalogVersion = "2026-11-05.1";
```

Minutes: VOCAB 3, GRAMMAR_TIP 2, PRONUNCIATION 3, SPEAKING 7 (3 questions), ROLEPLAY 6. Activity ids look like `A1_INTRO_SPEAKING`, version 1. Prerequisites: U2 needs U1; U3–U6 need U2.

| # | Unit (vi title) | SPEAKING topic + codes | Vocabulary to author (6–8) | Sentence patterns (2–3) | Pronunciation | Roleplay |
|---|---|---|---|---|---|---|
| U1 `UNIT_A1_GREETINGS` | Chào hỏi cơ bản | `social-situations`: `GENERAL_SOCIAL_SITUATIONS_B_001` ✅, `_B_003` ✅, **`_B_006` NEW** "Say hello to a new neighbour and ask how they are." | hello, hi, good morning, goodbye, see you later, nice to meet you, how are you, fine | "Hello, I'm ___." · "How are you? — I'm fine, thanks." · "Nice to meet you." | hello, morning, thanks | — |
| U2 `UNIT_A1_INTRO` | Giới thiệu bản thân | `social-situations`: `_B_002` ✅, **`_B_007` NEW** "Tell me your name and where you are from.", **`_B_008` NEW** "Where do you live? Tell me two or three things about it." | name, live, from, city, student, job, hobby, like | "My name is ___." · "I'm from ___. I live in ___." · "I'm a ___ and I like ___." | name, live, city | `party-meeting-v1` |
| U3 `UNIT_A1_FAMILY` | Nói về gia đình | `family-and-friends`: `GENERAL_FAMILY_FRIENDS_B_001` ✅, `_B_002` ✅, `_B_005` ✅ (review A1 fit) | mother, father, brother, sister, parents, family, live with, years old | "I have ___ brother(s)/sister(s)." · "This is my ___." · "He/She is ___ years old." | mother, brother, three | — |
| U4 `UNIT_A1_ROUTINE` | Thói quen hằng ngày | `daily-routine`: `GENERAL_DAILY_ROUTINE_B_001` ✅, `_B_002` ✅, `_B_005` ✅ | get up, have breakfast, go to school/work, every day, usually, in the morning, go to bed | "I get up at ___." · "I usually ___ in the morning." · "Before bed, I ___." | usually, breakfast, work | — |
| U5 `UNIT_A1_FOOD` | Đồ ăn và thức uống | `food-and-cooking`: `GENERAL_FOOD_COOKING_B_001` ✅, `_B_002` ✅, `_B_005` ✅ | rice, noodles, coffee, tea, water, lunch, dinner, delicious | "I like / I don't like ___." · "I'd like ___, please." · "I usually drink ___ with ___." | water, coffee, would | `ordering-at-a-cafe-v1` |
| U6 `UNIT_A1_FREE_TIME` | Thời gian rảnh và sở thích | `hobbies`: `GENERAL_HOBBIES_B_001` ✅, `_B_003` ✅, `_B_005` ✅ | free time, weekend, play, watch, read, music, sport, enjoy | "In my free time, I ___." · "I like + V-ing." · "I want to try ___." | weekend, music, enjoy | — |

- **3 new questions** (`GENERAL_SOCIAL_SITUATIONS_B_006..008`, BEGINNER, ACTIVE, GENERAL_OPEN_TOPIC/SITUATIONAL, 15/60/3, `speakora-original`) are added to `raw_data/General English Topics.csv` and imported with `npm run questions:import`.
- All Vietnamese glosses, example sentences and the A1 fit of every ✅ question are drafted by me and **must be reviewed by the team** before `status: "PUBLISHED"` (spec §2.1 "Điều kiện nội dung A1"). Questions flagged "review" may be swapped for `_B_003`.
- Vocabulary topic links are only shown when `learning-path:check` confirms the topic has vocabulary items. Otherwise the inline preview only.

## 8. Use cases (for the thesis)

| UC | Name | Relations |
|---|---|---|
| UC-L01 | Tạo lộ trình học | «include» UC-L09 Xem trước lộ trình; «extend» Báo thiếu nội dung (NO_CONTENT) |
| UC-L02 | Xem tổng quan lộ trình | «include» UC-L10 Đồng bộ tiến độ luyện nói, «include» UC-L11 Tính kế hoạch hôm nay; «extend» Xem gợi ý ôn tập (when a mapped tag exists); «extend» UC-L01 when EMPTY |
| UC-L03 | Xem chi tiết bước học | «include» UC-L10; «extend» UC-L04, UC-L05, UC-L06 |
| UC-L04 | Đánh dấu đã học kiến thức (VOCAB/GRAMMAR_TIP) | — |
| UC-L05 | Luyện nói từ lộ trình | «include» Giao bài và tạo phiên liên kết; «include» existing UC Luyện nói theo chủ đề / Nộp bài / Xem kết quả; «extend» Tiếp tục phiên đang làm; «extend» Luyện lại |
| UC-L06 | Mở hoạt động tùy chọn (phát âm, hội thoại AI) | «include» existing UC Luyện phát âm / Hội thoại AI (navigation only) |
| UC-L07 | Điều chỉnh lộ trình | «extend» Đổi thời lượng (update in place); «extend» Đổi mục tiêu/mức («include» UC-L09, archives the old roadmap) |
| UC-L08 | Xem thẻ "Hôm nay học gì?" trên trang chủ | «include» UC-L11; «extend» CTA tạo lộ trình |
| UC-L09/10/11 | Xem trước lộ trình / Đồng bộ tiến độ / Tính kế hoạch hôm nay | system sub-use-cases |

Actor: Học viên (signed in, onboarded). Worker/AI assessment is an existing secondary actor and is unchanged.

## 9. Implementation steps (each step ends with its verification)

0. Done 2026-11-05: spec moved to `docs/specs/learning-path-mvp-v1.1.md`, this plan saved, indexes updated.
1. Catalog types + A1 catalog + `validateCatalog`. Verify: `npx vitest run src/modules/learning-path/catalog`.
2. Pure logic: `select-units`, `step-status`, `today-plan`, `review`, `goals`. Verify: `npx vitest run src/modules/learning-path` + `npm run check`.
3. Migration `202611050001_learning_path.sql` + `src/modules/learning-path/migration.test.ts` (regex: partial unique ACTIVE index, both progress uniques, launch uniques, grants/revokes, `create_roadmap_practice_session` calls `create_general_practice_session`, sync checks `status = 'COMPLETED'` and `session_kind is null`). Verify: `npx vitest run src/modules/learning-path/migration.test.ts`.
4. SQL integration test `src/modules/learning-path/sql.integration.test.ts` (copy the Docker helpers from `vocabulary-learning/sql.integration.test.ts`; stub topics/questions/practice tables; apply the needed migrations). It covers concurrent confirm, replay, revision conflict, launch atomicity and resume, sync rules, and one session → one activity. Verify: `V2_SQL_TEST=1 npx vitest run src/modules/learning-path/sql.integration.test.ts`.
5. Repository + errors + http (fake Supabase client via `vi.hoisted`/`vi.mock("server-only")`, like `practice/repository.test.ts`). Asserts owner filters, the read path never calls `insert`/`upsert`/`rpc` writes (TC-34), and acknowledge rejects SPEAKING or unassigned activities. Verify: `npx vitest run src/modules/learning-path/repository.test.ts`.
6. API routes + route tests (401 when signed out, 400/404/409 mapping). Verify: `npx vitest run src/app/api/learning-path` + `npm run check`.
7. Pages + components + nav + middleware + i18n. Verify: `npm run check`, `npm test` (nav-model and i18n tests), manual desktop check with `npm run dev`.
8. Dashboard card + practice-page return link. Verify: `npx vitest run src/components/dashboard src/modules/dashboard` + `npm run check`.
9. Content: CSV rows `_B_006..008`, then `npm run questions:check` and `npm run questions:import -- "raw_data/General English Topics.csv"`. Add the `scripts/learning-path-check.ts` script (`npm run learning-path:check`: codes exist + ACTIVE + same topic, topic slugs, vocabulary topic exists, scenario keys exist). Verify: script exits 0 against `.env`.
10. Seed `scripts/seed-learning-path-demo.ts` (`npm run learning-path:seed-demo -- --password <p> [--email demo.learningpath@speakora.local] [--reset]`). It creates the auth user via `auth.admin.createUser` (email confirmed), profile with onboarding completed (A1, "Giao tiếp", 15 min), confirms a roadmap through the same RPC, acknowledges U1 VOCAB/GRAMMAR, and builds one launched U1 SPEAKING session via `create_roadmap_practice_session`. It then inserts answers (tiny silent WAV uploaded to `speaking-answers`), transcripts and a GENERAL `session_assessments` row with `recommendation_tags: ["GRAMMAR", "SOCIAL_SITUATIONS"]`, marks the session COMPLETED, and runs sync. U2 VOCAB is acknowledged so U2 is IN_PROGRESS. `--reset` deletes only that email's user (cascade). Without it the script refuses when the user exists. `parseArgs` is unit-tested. Verify: `npx vitest run scripts/seed-learning-path-demo.test.ts`, then run it and open `/learning-path`.
11. Playwright: add `@playwright/test`, `playwright.config.ts` (`testMatch: "e2e/**/*.e2e.ts"`, so Vitest's default `*.spec/test` glob doesn't pick it up), `e2e/learning-path.e2e.ts`, `npm run test:e2e`. Flow: sign in as a fresh test user (created by the seed script with `--email e2e…`, no roadmap) → `/learning-path` → choose Giao tiếp A1 15 min → preview shows ≥3 steps → confirm (double-click to check a single roadmap) → open Bước 1 → Đã học VOCAB + GRAMMAR → Luyện nói → URL is `/practice/<id>` → back on `/learning-path`, SPEAKING shows "đang làm" and the step is not complete. Then sign in as the seeded demo user → U1 COMPLETED, SPEAKING has "Xem phản hồi", review suggestion for GRAMMAR, U2 current. Verify: `npm run dev` + `npm run test:e2e`.
12. Docs: `docs/architecture/learning-path.md`, `docs/demo-script.md` section, `docs/README.md` index. Final: `npm test`, `npm run check`, `npm run build`.

## 10. TC-01..36 coverage

Automated with unit / repository / migration / SQL integration / route tests, or E2E:

| Tests | Coverage |
|---|---|
| TC-01 | E2E + `pageState` unit |
| TC-02 | Selection unit + E2E |
| TC-03 | Unit (non-A1 level → NO_CONTENT) |
| TC-04 | SQL concurrent confirm + E2E double click |
| TC-05 | Status unit + repository acknowledge |
| TC-06 | E2E (open other step, no progress change) |
| TC-07 | Status unit (PROCESSING → WAITING_ASSESSMENT) |
| TC-08, 09, 10, 11, 19, 21, 22, 32 | SQL sync tests |
| TC-12, 13, 28 | Review unit |
| TC-14 | Today unit + SQL minutes update |
| TC-15 | SQL (archive + new ACTIVE, completions keyed by activity version persist) |
| TC-16 | SQL revision conflict (completion merge is implicit, since completions aren't in the roadmap row) |
| TC-17, 36 | `pageState` / selection unit |
| TC-18, 24, 25 | Catalog validation + selection unit + check script |
| TC-20 | Route tests |
| TC-23 | Unit (version mismatch ≠ DONE) |
| TC-27 | Today unit |
| TC-34 | Repository test (read path has no writes) |
| TC-35 | Repository + route tests |

Modified or dropped because of the MVP simplifications:

| Tests | Change |
|---|---|
| TC-26 | Modified: no stored plan; unit test that done-today items stay and the remaining budget shrinks |
| TC-29 | Dropped (no preview token / CATALOG_CHANGED); replaced by "confirm recomputes" unit/repository test |
| TC-30 | Kept as a requestId replay SQL test (no token expiry involved) |
| TC-31 | Modified: no PENDING; SQL test that a failure inside `create_general_practice_session` leaves no launch and no session, and a retry with the same requestId succeeds |
| TC-33 | Modified: no review item state; unit test that an old session never clears a suggestion and only a newer launched session without the tag does; knowledge review has no separate "đã ôn" confirmation this round |

## 11. Risks / breaking-change points

- **Free speaking flow**: `create_general_practice_session`, `POST /api/practice/sessions`, the worker and the result route are **not modified**. The only touch is the optional `returnHref` prop on `PracticeSession` (default undefined), so existing tests should pass unchanged.
- Calling `create_general_practice_session` from plpgsql: its OUT column names (`session_id`, …) can clash with variables. Use `#variable_conflict use_column` or aliases; covered by the SQL integration test.
- Roadmap sessions still grant XP/streak and count as "seen" for free-practice question selection. Intended, but worth stating in docs.
- Admin can archive or edit a question used by the catalog. Launch then returns `SOURCE_UNAVAILABLE`, and `learning-path:check` catches it. Question `version` is not pinned (the session snapshot records it).
- Adding 3 questions to `social-situations` changes free practice for that topic slightly (more BEGINNER candidates).
- Partial unique index race on confirm: must be mapped to a replay lookup or a clean 409, not a 500.
- Dashboard now runs one more read in `Promise.all`. Keep it to two or three queries to avoid regressing the recent performance work (commit 276559a).
- Playwright adds a devDependency and a browser download. The e2e test needs a dev server and a live Supabase, so it is not part of `npm test`.
- Catalog copy is not reviewed yet: shipping unreviewed content would violate spec §2.1, so the units stay `DRAFT` in production until the team signs off (the seed/e2e can use them in dev).

## 12. Decisions already taken (from the Q&A)

The user picked the recommended option in every case:

| Topic | Decision |
|---|---|
| Dashboard card | Replaces next-lesson-card when an ACTIVE roadmap exists; otherwise CTA only |
| Missing intro questions | Add `GENERAL_SOCIAL_SITUATIONS_B_006..008` |
| Playwright scope | UI up to the bound launch + seeded graded user |
| Sync | Client POST `/sync`; no worker change |
| PRONUNCIATION | Link to the vocabulary topic page, untracked |
| Seed reruns | `--reset` for the demo email only |
| SPEAKING length | 3 questions per activity |
| Practice page | Shows "Quay lại lộ trình" only for launched sessions |

## Verification (end-to-end)

`npm test` · `npm run check` · `V2_SQL_TEST=1 npx vitest run src/modules/learning-path/sql.integration.test.ts` · `npm run learning-path:check` · `npm run learning-path:seed-demo -- --password … --reset` · `npm run dev` + `npm run worker`, then the manual demo flow in spec §11 on desktop (record → worker grades → back to `/learning-path` → sync marks SPEAKING DONE) · `npm run test:e2e` · `npm run build`.

## Implementation notes (2026-11-05)

- Done and verified locally: steps 0–12. `npm test`, `npm run check`, `npm run build` and the opt-in SQL integration test (`V2_SQL_TEST=1`, 8 tests on Docker Postgres with the real `create_general_practice_session`) pass. Architecture: [learning-path.md](../architecture/learning-path.md).
- Live project (2026-11-07): migration applied by hand; `GENERAL_SOCIAL_SITUATIONS_B_006..008` inserted on their own (the CLI importer refuses a 3-row file because each topic needs 5 active rows, and importing the full CSV would overwrite live edits); `npm run learning-path:check` passes; demo and e2e accounts seeded; `npm run test:e2e` passes (2/2) against `npm run dev`.
- Seed audio is a silent WebM made with ffmpeg-static, because the `speaking-answers` bucket accepts only webm/mp4/ogg.
- Deviation: the six units ship as `PUBLISHED` rather than `DRAFT`, so dev, the seed and the e2e test work without a flag. The content review (spec §2.1) is still required before a real release; flip a unit to `DRAFT` to hide it.
- `@playwright/test` is pinned at ^1.56.1 (Next 15.5 declares an optional peer of ^1.51.1). The e2e spec skips itself unless `E2E_FRESH_EMAIL`, `E2E_DEMO_EMAIL` and `E2E_PASSWORD` are set.
- The catalog check found that topic slugs repeat across modes (`daily-routine` exists in IELTS and GENERAL); all lookups filter on the GENERAL mode.
- UX revision (2026-11-08): the overview showed the same step in three blocks and mixed activities from several steps in "Hôm nay học gì?". It now has one card for the current step (checklist + next action + one review hint) above the step map, and the step page numbers the three required tasks, previews the speaking prompts and groups the optional ones. The minute-budget today plan (`today-plan.ts`) was removed, so TC-14, TC-26 and TC-27 no longer apply as written: minutes are informational and the next step is suggested only after the current one is completed.
- Road-map layout (2026-11-08): three layout previews were compared and the "winding road" one was applied to the overview (`roadmap-overview.tsx`, now a client component). UI only: no change to logic, API or schema.

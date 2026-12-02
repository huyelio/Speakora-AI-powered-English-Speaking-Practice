# Admin Area

Status: Phases 1 and 2 implemented (2026-11-04/05): question bank, dashboard, audit log, processing jobs, topics, vocabulary and learner accounts with locking. Grammar lessons added 2026-11-15 ([plan](../plans/2026-11-15-grammar-library.md)). See [phase 1](../plans/2026-11-04-admin.md) and [phase 2](../plans/2026-11-04-admin-phase-2.md).

## Actors and roles

Speakora has three actors: Guest, Learner and Administrator. An administrator is a signed-in user with a row in `public.user_roles` (`role = 'ADMIN'`, the only level). Roles live outside `profiles`, because a profile row only exists after onboarding. An admin keeps the normal learner flow, and is counted in statistics and the leaderboard like any learner.

The first admin is granted from the command line with the service-role key in `.env`:

```powershell
npm run admin:grant -- you@example.com            # grant
npm run admin:grant -- you@example.com --revoke   # revoke
```

The account must already exist (sign up first). Each grant or revoke is written to the audit log with a null actor, which the log shows as "CLI".

## Authorization

The server uses the service-role key, so RLS does not protect admin data. Every entry point checks the role in code:

- **Middleware** (`src/middleware.ts`, `src/lib/supabase/auth-middleware.ts`) only redirects signed-out visitors from `/admin` to sign-in. It does not read the role, which would cost a database query on every request. (Until 2026-11-21 the file sat at the repository root, where Next.js ignores it because the app lives in `src/`; the layout's own redirect covered for it.)
- **Language.** The middleware sets the `x-speakora-locale: en` request header on `/admin`, and `getLocale()` prefers it over the cookie, so the admin area is always English whatever the account's language.
- **Pages.** `src/app/admin/layout.tsx` calls `checkAdmin()` from `src/modules/admin/auth.ts`. A signed-in non-admin gets a 404, so the area is not advertised.
- **APIs.** Every `src/app/api/admin/**/route.ts` handler returns `adminRequest(...)` from `src/modules/admin/http.ts`:
  - no user → 401 `UNAUTHORIZED`
  - no role → 403 `FORBIDDEN`
  - `AdminError` → its own status
  - anything else → 500 without details
  - responses are `no-store`

  `src/app/api/admin/routes-guard.test.ts` fails if a handler skips it.

`user_roles` and `admin_audit_logs` have RLS enabled with no policies, and their privileges are revoked from `anon` and `authenticated`. Admin RPCs are granted to `service_role` only.

## Audit log

`public.admin_audit_logs` stores, for each action:

- the actor (null for the CLI)
- an action code (`QUESTION_CREATE`, `QUESTION_UPDATE`, `QUESTION_STATUS`, `QUESTION_IMPORT`, `ROLE_GRANT`, `ROLE_REVOKE`)
- the entity type and id
- `before` and `after` JSON
- `metadata`
- `created_at`

A trigger makes the table append-only. `actor_user_id` has no foreign key, so the history survives account deletion. The admin RPCs write the audit row in the same transaction as the change, so a change cannot exist without its entry. The `/admin/audit` page filters by action and Vietnam-time date range, and links each question to its history.

## Question bank management

| Route | Purpose |
| --- | --- |
| `/admin/questions` | Filter by mode, topic, difficulty, status and text (code or prompt); 25 per page. |
| `/admin/questions/new`, `/admin/questions/[id]` | Create or edit content, timings and prompt items; hide or restore. The edit page shows how many sessions used the question. |
| `/admin/questions/import` | Upload a CSV, preview every row, choose which changed rows to overwrite, then commit. |

**Editing.** `admin_save_question` changes the row in place and sets `version = version + 1`. It checks the version the admin loaded (optimistic concurrency): a stale edit raises `VERSION_CONFLICT`, which the API returns as 409. The question code and mode cannot change after creation.

**Hiding.** `admin_set_question_status` sets `ARCHIVED` and leaves `version` unchanged. Questions are never deleted; `session_questions.question_id` is `ON DELETE RESTRICT` anyway.

**Import.** The flow has two steps:
1. `POST /api/admin/questions/import/preview` validates the file with the shared `src/modules/questions/csv.ts`. It reports every bad row with its row number, checks types against the database and compares existing codes field by field. Each row comes back as `new`, `changed`, `unchanged` or `error`.
2. `POST /api/admin/questions/import` re-parses and re-validates the file, checks the SHA-256 the preview returned, and calls `admin_import_questions`. That RPC runs as one transaction:
   - it inserts new questions and topics;
   - it overwrites only the codes the admin ticked;
   - it never changes the status of an existing question;
   - it never renames or re-activates an existing topic, and never changes an existing group.

**General topic coverage.** A General topic needs 5 active questions to start a session. The preview counts the questions already in the database plus the new active rows, and only warns, because adding to an existing topic is legitimate.

**The CLI behaves differently.** `npm run questions:import` still upserts: it re-activates and renames topics and overwrites status. Prefer the admin import for live content.

## Processing jobs

`/admin/jobs` lists STT and assessment jobs. Jobs exist only for practice sessions.

- **Data.** `admin_list_jobs` joins each job to its session and to the owner's email in `auth.users`; guest sessions show as "Khách".
- **Filters.** Status defaults to `FAILED`. Other filters are type, a Vietnam-time date range on `updated_at`, and error text or a session id prefix.
- **Retry.**
  - Retry works per session: `POST /api/admin/jobs/sessions/[sessionId]/retry` calls `admin_retry_session_jobs`.
  - That RPC wraps the existing atomic `retry_failed_processing_jobs`, which resets every failed job and answer of a `FAILED` session and moves the session to `PROCESSING`.
  - It writes a `JOBS_RETRY` audit entry with the failed jobs' errors.
  - A session with nothing to retry returns 409 `NOT_RETRYABLE`, for example when it was already retried or is still processing.
  - The worker then picks the jobs up as usual.

## Topics

`/admin/topics` lists every topic with its mode, difficulty, active/total questions and words, session count and visibility.

- **Usage counts.** `admin_list_topics` computes them; the about 36 rows are filtered in memory.
- **Creating.** `admin_save_topic` sets the mode, slug, name, description and difficulty. New topics start hidden, so an empty topic never reaches a learner hub.
- **Editing.** Only the name, description and difficulty change. Slug and mode are fixed because URLs, CSV imports and topic icons use them.
- **Renaming.** History reads topic names live, so the form warns with the number of old sessions that will show the new name.
- **Hiding.** `admin_set_topic_active` takes a confirmation that spells out the effects: the topic disappears from hubs and new sessions, learners lose pronunciation and weak-word retries in it, and mastery totals drop. Old results stay.
- **Audit actions:** `TOPIC_CREATE`, `TOPIC_UPDATE`, `TOPIC_VISIBILITY`.

## Vocabulary

`/admin/vocabulary` lists General-mode words, filtered by topic, level, CEFR (including "not labelled"), status and text.

- **Creating and editing.** `admin_save_vocabulary_item` handles both. The CEFR label must fit the level, mirroring the table CHECK. Edits are checked against the loaded `updated_at` (`VERSION_CONFLICT`, 409).
- **Learner history warning.** Review history follows the item id, so the form warns, using `admin_vocabulary_usage`, when changing the text of a word learners have studied.
- **Hiding.** `admin_set_vocabulary_status` with `ARCHIVED`, behind a confirmation.
- **JSONL import.** It shares validation with `npm run vocabulary:import` through `src/modules/vocabulary/import-rows.ts`, which reports every bad line with its number, including duplicates and CEFR/level mismatches.
  - It uses the same preview table and SHA-256 confirmation as the CSV import.
  - Words match on `source::source_ref`.
  - `admin_import_vocabulary` writes all or nothing, inserts new words, overwrites only ticked rows and never changes the status of an existing word.
  - Unlike the CLI, the admin import accepts hidden General topics, so a new topic can be filled before it is shown.
  - The CLI still upserts and re-activates hidden words.
- **Audit actions:** `VOCAB_CREATE`, `VOCAB_UPDATE`, `VOCAB_STATUS`, `VOCAB_IMPORT`.

## Grammar

`/admin/grammar` lists grammar lessons (filters: text in title or slug, topic, CEFR, status) and shows which roadmap steps use each slug (`grammarSlugUsage()` over the in-code catalog). See [Grammar library](grammar.md) for the lesson shape.

- **Creating and editing.** `admin_save_grammar_item` handles both. The form enforces the length and count limits of `grammarLimits` (`src/modules/grammar/types.ts`) with live counters and a learner preview. Edits send the loaded `version`, which the RPC checks (`VERSION_CONFLICT`, 409) and raises. The slug never changes.
- **Status.** `admin_set_grammar_status`: DRAFT→PUBLISHED, PUBLISHED→ARCHIVED, ARCHIVED→PUBLISHED, never back to DRAFT. Publishing, and saving a lesson that is not a draft, require an explanation and 1–4 patterns with at least one example each.
- **Deleting.** `admin_delete_grammar_item` removes only a DRAFT nobody has learned (`IN_USE`, 409, otherwise).
- **Roadmap notice.** Editing a lesson a step uses shows that edits apply to roadmaps confirmed later; hiding it warns that new learners will not get that step.
- **Audit actions:** `GRAMMAR_CREATE`, `GRAMMAR_UPDATE`, `GRAMMAR_STATUS`, `GRAMMAR_DELETE` (entity type `grammar_item`).

## IELTS test sets

`/admin/ielts-sets` builds IELTS test sets from Part 1 clusters and one Part 2+3 cluster, creates new clusters inline, and publishes a set after its questions are read. See [IELTS test sets](ielts-test-sets.md) for the RPCs, sharing limits and audit actions (`IELTS_SET_CREATE`, `IELTS_SET_UPDATE`, `IELTS_SET_STATUS`, `IELTS_SET_DELETE`, entity `ielts_test_set`).

## Learners and account locking

`/admin/learners` lists accounts from `auth.users` with profile name, join date, last activity, XP and badges (locked, admin, not onboarded), via `admin_list_learners`. The detail page (`admin_get_learner`) adds:

- streaks;
- session counts per kind;
- the 10 latest sessions;
- the lock history from the audit log.

**Lock rules.** A lock is a row in `public.user_account_locks` with a required reason of 3–500 characters.

- `admin_lock_user` refuses yourself (`CANNOT_LOCK_SELF`), another admin (`CANNOT_LOCK_ADMIN`; revoke the role with the CLI first) and an existing lock (`ALREADY_LOCKED`).
- Unlocking deletes the row. The history stays in the audit log (`USER_LOCK`, `USER_UNLOCK`).

**Enforcement.**

- **Web.** `getRequestUser()` in `src/lib/supabase/auth-server.ts` checks `isAccountLocked()` (`src/lib/supabase/account-lock.ts`, one cached primary-key read per request). A locked user resolves to `null`, so every page, API and server action treats them as signed out.
- **Sign-in.** `signIn` and the email-link callback sign a locked account straight back out; sign-in shows "Tài khoản của bạn đã bị khóa…".
- **Failed lookups.** A failed lock lookup is logged and treated as not locked (decision 2026-11-05), so a database hiccup never signs everyone out.
- **Browser.** The browser has no Supabase client and the publishable key is server-only, so a locked user's still-valid JWT cannot reach the database directly.
- **Worker.** No change: queued jobs finish, and the learner sees the results only after an unlock.
- **Leaderboard.** `get_weekly_leaderboard` skips locked accounts.

## Effect on existing sessions

Every session type snapshots its content when it is created (`session_questions.prompt_snapshot`, pronunciation and vocabulary item `snapshot`, conversation `scenario_snapshot`). Editing or hiding a question therefore never changes an existing session, its TTS audio (cache keys hash the snapshot text) or a pending assessment (the worker reads the snapshot). The remaining live reads are:

- **Topic names and slugs** in history and topic labels. Hiding a topic keeps the row, so labels are unaffected. Renaming a topic (Phase 2) would relabel old sessions.
- **Status checks** in pronunciation "practice again", V2 weak-word retry and vocabulary mastery totals. These filter on live status, so hidden words or topics drop out of them.

## Dashboard

`admin_dashboard_stats(p_days)` returns, for 7, 30 or 90 Vietnam-time days:

- onboarded learners: total and new
- learners with at least one session
- sessions per day, by kind (practice, pronunciation, vocabulary and conversation; guest IELTS sessions included)
- failed `processing_jobs`: in the window and in total

The dashboard compares today's sessions with yesterday's using the last two days of that series. It also lists the 8 most recently failed jobs, read directly from `processing_jobs` (`listRecentFailedJobs` in `src/modules/admin/stats.ts`). The admin UI uses the A5 tokens and is light-only, like the rest of the app. The sidebar shows Phase 2 entries (topics, vocabulary, jobs, learners) as disabled "Sắp có" items.

## Verification

- **Unit and repository tests:** `npx vitest run src/modules/admin src/app/api/admin src/modules/questions scripts/admin-grant.test.ts`.
- **SQL behaviour:** check it against real PostgreSQL with PGlite, which is not a project dependency:

  ```powershell
  node scripts/verify-admin-migrations.mjs <path-to>/@electric-sql/pglite/dist/index.js
  ```

  The legacy question-bank tables are stubbed there with the unique keys the CSV importer relies on: `practice_modes(code)`, `question_types(mode_id, code)`, `topics(mode_id, slug)`, `question_groups(code)` and `questions(code)`.

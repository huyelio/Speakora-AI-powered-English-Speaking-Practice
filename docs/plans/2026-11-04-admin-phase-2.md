# Admin area, phase 2: jobs, topics, vocabulary, learners

Date: 2026-11-04. Status: implemented (steps 2.1–2.4, finished 2026-11-05). Verified with unit, repository, route and migration tests and against PGlite (`scripts/verify-admin-migrations.mjs`). Not yet verified against the live Supabase project: migrations `202611040005`–`202611040008` must be applied.

## Implementation notes (deviations from the plan below)

- **A failed lock lookup fails open.** It is logged and treated as not locked (user decision 2026-11-05).
- **The admin vocabulary import accepts hidden General topics.** That lets an admin fill a new, still hidden topic. The CLI keeps requiring an active topic.
- **Vocabulary JSONL validation now also catches problems the old CLI let through to the database:**
  - duplicate `source`/`source_ref` keys in one file;
  - CEFR labels that do not fit their level;
  - invalid statuses.

  `npm run vocabulary:import -- --dry-run` still reports the same 160 rows in 16 topics.
- **New topics start hidden** unless "show now" is ticked, so an empty topic never reaches learners.
- **Topic session counts** cover practice, pronunciation and vocabulary sessions. Conversation sessions have no topic.
- **No `lower(word)` index was added.** The plan made it conditional, and the bank has about 3k words.
- **The lock-bypass check found no browser Supabase client.** The publishable key is never sent to the client. Follows [phase 1](2026-11-04-admin.md); current behaviour is in [Admin area](../architecture/admin.md).

## Context

Phase 1 delivered the ADMIN role, question-bank management, the dashboard and the audit log. The sidebar already lists four more entries as "Sắp có" (soon). This phase builds them, one at a time:

1. processing jobs
2. topics
3. vocabulary
4. learners

Each step is usable as soon as it ships. Phase 1 conventions still apply:

- Every `/api/admin/**` handler returns `adminRequest(...)`, and `routes-guard.test.ts` enforces it.
- Writes go through `security definer` RPCs that call `write_admin_audit` in the same transaction.
- Nothing is hard-deleted.
- UI copy is Vietnamese through `t()`, using the existing admin shell, table, toast, dialog and empty-state components.
- Pages are verified at desktop width through the `/dev-preview/admin` harness.

## What the code says (verified 2026-11-04)

1. **Processing jobs exist only for practice sessions.**
   - `processing_jobs` columns: `id`, `session_id`, `answer_id`, `job_type` (STT, ASSESSMENT), `status` (QUEUED, RUNNING, SUCCEEDED, FAILED), `attempt_count`, `max_attempts`, `next_retry_at`, `locked_at`, `locked_by`, `error_message`, timestamps.
   - There is no `user_id`. The owner is `practice_sessions.user_id`, which is null for guests.
   - Pronunciation and conversation run inside the request and have no jobs.
2. **`retry_failed_processing_jobs(p_session_id)` already retries a whole session atomically.**
   - It only acts when the session is `FAILED`.
   - It resets that session's failed jobs and answers, and moves the session to `PROCESSING`.
   - The worker's failure handler marks the session `FAILED` once a job runs out of attempts, so every exhausted job is retryable this way.
3. **Topics are shared by every mode.**
   - Columns: `mode_id`, `name`, `slug`, `description`, `difficulty_level`, `is_active`, unique `(mode_id, slug)`.
   - The slug appears in URLs (`/vocabulary/topics/[slug]`), CSV imports and icon lookup. Topics without an icon fall back to a generic one (`src/components/ui/topic-icon.tsx`).
   - These places read topic names live, so a rename relabels old sessions:
     - history (`src/modules/dashboard/repository.ts`)
     - `src/modules/pronunciation-practice/repository.ts`
     - `src/modules/vocabulary/repository.ts`
     - `src/modules/vocabulary-learning/repository.ts`
4. **Vocabulary has no "sets".**
   - `vocabulary_items` hang off General-mode topics.
   - Columns: `word`, `meaning_vi`, `definition_en`, `example_sentence`, `pronunciation_ipa`, `level`, `cefr_level`, `status` (DRAFT, ACTIVE, ARCHIVED), `source`, `source_ref`.
   - Constraints:
     - `unique (source, source_ref)`;
     - a CHECK that ties `cefr_level` to `level` (BEGINNER → A1/A2, INTERMEDIATE → B1/B2, ADVANCED → C1/C2);
     - non-empty word, meaning and example.
   - Sessions snapshot each word. Learner history (`vocabulary_reviews`) is keyed by the item id, so editing a word's text moves that history to the new text.
5. **The JSONL importer** (`scripts/vocabulary/import-vocabulary.mjs`):
   - `validateImportRow` collects errors per row, but the CLI prints only the first 10.
   - It upserts on `(source, source_ref)` and sets `status` to `ACTIVE` when the row has none, which re-activates hidden words.
6. **Auth.**
   - `getRequestUser()` (`src/lib/supabase/auth-server.ts`) verifies the JWT locally and is `cache()`d per request. 38 files call it; `resolveSessionPrincipal` falls back to it for every API.
   - The sign-in page does not redirect signed-in users, so making `getRequestUser()` return null for a locked user cannot cause a redirect loop.
   - `signIn` in `src/modules/auth/actions.ts` calls `signInWithPassword` and then redirects.

## Decisions (confirmed with the user on 2026-11-04)

Carried over from phase 1:

- One ADMIN level. Edits go through audited RPCs. Hiding is a status change. Import previews per row, overwrites only ticked rows, never changes the status of existing content, and commits atomically.
- Locking blocks new requests immediately. Jobs already queued finish, and the worker is unchanged. There is no Supabase Auth ban.

New:

- **Topic rename: allow it, with a warning.** The form shows how many sessions will show the new name. The slug and mode cannot change after creation.
- **Locking rules.** An admin cannot lock themselves or another admin; revoke the role with `npm run admin:grant -- <email> --revoke` first. Guest sessions are unaffected.
- **Locked learners are hidden from the weekly leaderboard** until unlocked.
- **Order:** jobs, then topics, then vocabulary, then learners. All four are in scope.
- **Editing a word that learners have studied** is allowed. The form warns with the number of learners who have reviews for it.

## Use cases

These extend phase 1's UC-A0 (verify admin role) and UC-A1 (record audit entry). Every use case includes UC-A0; every mutating one also includes UC-A1.

| ID | Use case | Relations |
|---|---|---|
| UC-A11 | Browse and filter processing jobs (type, status, date, error text) | Includes A0 |
| UC-A12 | View a failed session's jobs and errors | Extends A11 |
| UC-A13 | Retry a failed session's jobs | Extends A12. Includes A1 |
| UC-A14 | Browse topics (mode, visibility, counts of questions, words and sessions) | Includes A0 |
| UC-A15 | Create or edit a topic (name, description, difficulty) | Includes A0, A1. Extended by A16 |
| UC-A16 | Hide or show a topic | Extends A15 (also from the list row menu). Includes A1 |
| UC-A17 | Browse and filter vocabulary (topic, level, CEFR, status, word) | Includes A0 |
| UC-A18 | Create or edit a word | Includes A0, A1. Extended by A19 |
| UC-A19 | Hide or show a word | Extends A18 (also from the row menu). Includes A1 |
| UC-A20 | Import vocabulary from JSONL with preview | Includes A0, A1 and a per-row preview like phase 1's A7. Extended by an overwrite choice like A8 |
| UC-A21 | Browse learners (search by email or name) | Includes A0 |
| UC-A22 | View learner detail (profile, XP, sessions, lock history) | Extends A21 |
| UC-A23 | Lock or unlock a learner | Extends A22. Includes A1 |

## Step 2.1: processing jobs

**Migration `2026MMDD0001_admin_jobs.sql`.** The timestamp is set when the file is written.

- **`admin_list_jobs(p_status text, p_job_type text, p_from date, p_to date, p_q text, p_limit int, p_offset int) returns jsonb`**
  - Returns `{ items, total }`. Each item holds the job fields, the session status and mode, the owner email (from `auth.users`, or null for a guest) and `is_guest`.
  - Dates are Vietnam-time days on `updated_at`. `p_q` matches `error_message` or a session id prefix.
  - It is an RPC because the owner email lives in `auth.users`, which PostgREST does not expose.
- **`admin_retry_session_jobs(p_actor uuid, p_session_id uuid) returns jsonb`**
  - Captures the failed jobs, calls `retry_failed_processing_jobs`, and writes a `JOBS_RETRY` audit row (failed job ids and errors before, retried count after).
  - Returns `{ retried }`. Zero means the session was not `FAILED` (already retried or in progress).
- Service-role grants only.

**Module `src/modules/admin/jobs.ts`.** Contains `readJobFilters` (pure), `listJobs` and `retrySessionJobs`.

**API.**

| Method | Path | Input | Output | Errors |
|---|---|---|---|---|
| GET | `/api/admin/jobs` | `status`, `type`, `from`, `to`, `q`, `page` | `{ items, total, page, pageSize }` | 400 |
| POST | `/api/admin/jobs/sessions/[sessionId]/retry` | — | `{ retried }` | 404 unknown session, 409 `NOT_RETRYABLE` when `retried = 0` |

**UI.**
- `/admin/jobs`:
  - Filters default to `FAILED`.
  - Table columns: time, type badge, status badge, error (clipped), attempts, session (short id with mode) and owner (email or "Khách").
  - Row menu: "Thử lại phiên này", behind a confirm dialog that says how many jobs restart and that results reach the learner normally, then a toast and a refresh.
- The dashboard's "Job lỗi gần nhất" card links to `/admin/jobs`.
- The sidebar entry is enabled.

**Tests.**
- Migration regex test: grants, `JOBS_RETRY` audit, delegation to `retry_failed_processing_jobs`.
- PGlite: extend `scripts/verify-admin-migrations.mjs` with sessions, jobs and answers stubs to cover retry, a no-op on a non-failed session, and filtering.
- `readJobFilters` unit test.
- Repository test with a fake client: RPC arguments and mapping.
- Route test: 409 when nothing was retried.

**Verify:**
- `npx vitest run src/modules/admin src/app/api/admin`
- `node scripts/verify-admin-migrations.mjs <pglite>`
- `npm run check`
- Screenshots via `/dev-preview/admin/jobs`.

## Step 2.2: topics

**Migration `2026MMDD0002_admin_topics.sql`.**

- **`admin_list_topics(p_mode text, p_active boolean, p_q text) returns jsonb`**
  - Returns each topic with `question_count` (active, total), `word_count` (active, total) and `session_count` across practice, pronunciation, vocabulary and conversation sessions where they reference topics.
  - There are only about 36 topics, so there is no paging.
- **`admin_save_topic(p_actor uuid, p_topic_id uuid, p_fields jsonb) returns jsonb`**
  - Create when `p_topic_id` is null: mode, slug, name, description, difficulty. The slug must match `^[a-z0-9]+(-[a-z0-9]+)*$` and be unique per mode.
  - Update: name, description, difficulty only.
  - Audits `TOPIC_CREATE` or `TOPIC_UPDATE` with before and after.
  - Raises `DUPLICATE_SLUG` or `INVALID_INPUT`.
- **`admin_set_topic_active(p_actor uuid, p_topic_id uuid, p_active boolean) returns jsonb`**: audits `TOPIC_VISIBILITY`.

**UI.**
- `/admin/topics`: table with mode, name, slug, difficulty, visibility badge, question, word and session counts, and a row menu (edit, show or hide, history).
- `/admin/topics/new` and `/admin/topics/[id]`: form. On edit, the slug and mode are read-only.
- Renaming shows: "N phiên cũ sẽ hiển thị tên mới".
- Hiding goes through a confirm dialog that explains the effects:
  - the topic disappears from hubs and new sessions;
  - learners can no longer retry pronunciation or weak words in it;
  - vocabulary mastery totals drop;
  - old results are unchanged.
- The question list's topic filter and the question form already show hidden topics with "(đã ẩn)".

**Tests.**
- Migration regex: slug immutability (no slug or `mode_id` in the update), audit actions, grants.
- PGlite: create, duplicate slug, rename, hide.
- Input validation unit tests.
- Repository and route tests.

**Verify:** the same commands as 2.1, plus the preview screenshots.

## Step 2.3: vocabulary

**Shared validation.** Port `validateImportRow`, `resolveTopicId` and the JSONL parsing from `scripts/vocabulary/import-vocabulary.mjs` to `src/modules/vocabulary/import-rows.ts` (pure, TypeScript):

- Errors are collected per line, with line numbers, and all of them are reported.
- The CEFR-to-level rule matches the database CHECK.
- The CLI becomes `scripts/vocabulary/import-vocabulary.ts`, run with tsx; the `vocabulary:import` script in `package.json` changes accordingly.
- The CLI keeps its upsert behaviour, as the question CLI did in phase 1. The difference is documented.
- Its tests move with it: `import-vocabulary.test.mjs` becomes a TypeScript test of the module.

**Migration `2026MMDD0003_admin_vocabulary.sql`.**

- **`admin_save_vocabulary_item(p_actor uuid, p_item_id uuid, p_expected_updated_at timestamptz, p_fields jsonb) returns jsonb`**
  - Create: the topic must be an active General topic; `source = 'admin-ui'`, `source_ref = id`; default status `DRAFT`.
  - Update: word, meanings, example, IPA, level, CEFR and topic.
  - Optimistic check on `updated_at` (the table has no version column), raising `VERSION_CONFLICT`.
  - Audits `VOCAB_CREATE` or `VOCAB_UPDATE`.
- **`admin_set_vocabulary_status(p_actor, p_item_id, p_status)`**: audits `VOCAB_STATUS`.
- **`admin_import_vocabulary(p_actor, p_rows jsonb, p_overwrite_refs text[], p_metadata jsonb)`**
  - All or nothing.
  - New `(source, source_ref)` rows are inserted, with their own status or `ACTIVE`.
  - Existing rows are updated only when their `source_ref` was ticked, and their status never changes.
  - Audits `VOCAB_IMPORT` plus one `VOCAB_UPDATE` per overwrite.
- An index on `vocabulary_items(lower(word))` for search, only if `EXPLAIN` shows a need (about 3k rows).

**Module `src/modules/admin/vocabulary/`.** Contains filters, input, repository and a pure `buildVocabularyPreview`. The repository also counts learners with `vocabulary_reviews` for an item, to drive the warning.

**API.** Mirrors the question routes:

| Method | Path |
|---|---|
| GET, POST | `/api/admin/vocabulary` |
| GET, PATCH | `/api/admin/vocabulary/[id]` |
| POST | `/api/admin/vocabulary/[id]/status` |
| POST | `/api/admin/vocabulary/import/preview` |
| POST | `/api/admin/vocabulary/import` |

The import routes take a multipart `.jsonl` up to 2 MB and use a SHA-256 hash, 409 `FILE_CHANGED` and 422 `IMPORT_INVALID`, as in phase 1.

**UI.**
- `/admin/vocabulary`: filters (topic, level, CEFR, status, word search), a table with word, IPA, meaning, level/CEFR badge and status badge, row menu, and paging.
- `/admin/vocabulary/[id]` and `/admin/vocabulary/new`: form with CEFR options limited by the chosen level. When learners have studied the word: "N người học đã có lịch sử với từ này; sửa chữ của từ sẽ gắn lịch sử đó vào nội dung mới."
- `/admin/vocabulary/import`: the same preview table pattern as the questions import.

**Tests.**
- Ported import-row tests.
- Preview unit tests: new, changed, unchanged and error rows, plus the CEFR/level mismatch.
- Migration regex: status never updated on overwrite, audit actions.
- PGlite: create, update conflict, import overwrite and skip.
- Route tests: 413, 422, 409.
- `npm run vocabulary:import -- <file> --dry-run` gives the same counts before and after the port.

## Step 2.4: learners and locking

**Migration `2026MMDD0004_admin_learners.sql`.**

- **`public.user_account_locks`**
  - Columns: `user_id uuid primary key references auth.users(id) on delete cascade`, `locked_by uuid null`, `reason text not null check (char_length(reason) between 3 and 500)`, `locked_at timestamptz default now()`.
  - RLS on with no policies; privileges revoked from `anon` and `authenticated`.
  - Unlocking deletes the row; the history stays in the audit log.
- **`admin_list_learners(p_q text, p_status text, p_limit int, p_offset int) returns jsonb`**
  - Returns `{ items, total }` from `auth.users` left-joined to `profiles`.
  - Each item has id, email, display name, created and last sign-in times, onboarding done, total XP, the last session time across the four session kinds, `is_admin` and `locked`.
  - Search matches email or display name. `p_status` is `ALL`, `LOCKED` or `ADMIN`.
- **`admin_get_learner(p_user_id uuid) returns jsonb`**: the same fields, plus streak, session counts per kind, the 10 most recent sessions (kind, topic, status, time) and the current lock.
- **`admin_lock_user(p_actor, p_user_id, p_reason)`**
  - Raises `CANNOT_LOCK_SELF` when the actor is the target, and `CANNOT_LOCK_ADMIN` when the target has a `user_roles` row.
  - Raises `ALREADY_LOCKED` when a lock already exists.
  - Audits `USER_LOCK`.
- **`admin_unlock_user(p_actor, p_user_id)`**: audits `USER_UNLOCK`.
- **Leaderboard:** `create or replace function public.get_weekly_leaderboard(...)` with the same body plus `and not exists (select 1 from user_account_locks l where l.user_id = t.user_id)`. The existing `src/modules/leaderboard/migration.test.ts` reads the old file and stays valid; a new test covers the replacement.

**Blocking a locked account.** This is the only change to the learner flow:

- **`getRequestUser()`.** After verifying the token, a cached read of `user_account_locks` (service-role client, primary-key lookup) makes a locked user resolve to `null`. Every page, API and server action that already treats `null` as signed out then blocks them, with no per-route edits. That covers practice uploads, pronunciation attempts, conversation turns, vocabulary and TTS.
- **`signIn`.** After a successful password check, if a lock exists, it signs out and returns "Tài khoản của bạn đã bị khóa. Hãy liên hệ quản trị viên." The same check runs in the auth callback route used by email links.
- **Admin pages.** `checkAdmin()` goes through `getRequestUser()`, so a locked admin would also lose access. That cannot happen, because admins cannot be locked.
- **Worker.** No change: queued and running jobs finish, and the locked learner cannot see the results until unlocked.

**UI.**
- `/admin/learners`: search, a status filter (all, locked, admins), a table with email, name, joined date, last activity, XP and badges, and a row menu (view, lock or unlock).
- `/admin/learners/[id]`: profile card, KPI tiles (XP, streak, sessions per kind), recent sessions, lock history from the audit log, and a lock or unlock action.
- Locking asks for a required reason in the confirm dialog. The action is hidden for admins and for yourself, and the API refuses both anyway.

**Tests.**
- Unit tests for `getRequestUser`: no lock returns the user; a lock returns null; a lock-lookup error fails closed (null) and is logged.
- `signIn` action test: a locked account is signed out and gets the message.
- Migration regex: lock rules, leaderboard filter, grants.
- PGlite:
  - lock and unlock;
  - self and admin refusal;
  - list and search;
  - a locked user leaves the leaderboard (with a stubbed `xp_events` table).
- Route tests: 403 for non-admins, 409 for `ALREADY_LOCKED`, 400 for a missing reason.
- Full `npm test` and `npm run build`, because `getRequestUser` is shared by every route.

## After each step

- Enable the sidebar entry (remove "Sắp có") and add its breadcrumb label in `src/components/admin/crumbs.ts`.
- Extend `/dev-preview/admin` with mock data for the new pages.
- Add the new keys to `src/i18n/en.ts`.
- Update `docs/architecture/admin.md`.
- Final check: `npm run check`, `npm test`, `npm run build`, the PGlite verification, and screenshots for review.

## Risks and possible breaking changes

- **`getRequestUser()` gains a database read.** Every signed-in request gets one primary-key lookup. It is deduplicated per request by `cache()`, but it adds latency and a new failure mode.
  - Fail closed (treat as signed out) when the lookup errors? That logs everyone out during a database outage.
  - Recommendation: fail closed for writes and APIs, log the error, and measure. This needs a final decision at step 2.4.
- **Lock bypass window.** A locked user's existing JWT stays cryptographically valid. Only code paths that go through `getRequestUser()` see the lock. Direct Supabase calls from the browser with the publishable key are limited by RLS to the user's own rows; locking does not stop those. A grep for client-side Supabase writes is part of step 2.4.
- **Hiding a topic** removes it from hubs and blocks retries and weak-word practice in it. Re-showing restores them.
- **Editing a word's text** reattaches learners' review history to the new text.
- **Vocabulary CLI.** Moving it to tsx changes the runtime, and full per-line error output changes its output. The CLI still re-activates hidden words, unlike the admin import.
- **Leaderboard.** Replacing `get_weekly_leaderboard` changes the function existing code calls. The signature and return shape stay identical, and the existing tests plus a new one cover it.
- **Retry ownership.** Retrying a guest session is allowed: the job runs, and the guest sees the result only with their own token.

## Out of scope

- Granting or revoking admins from the UI; the CLI stays the only path.
- Deleting accounts or data.
- Editing learner profiles, XP or streaks.
- Conversation scenario management (scenarios are code).
- Supabase Auth bans.
- Bulk actions across many rows.
- Notifying learners by email.

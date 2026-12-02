# Database and Storage

## Sources of Truth

The onboarding demo migration `202610110001_onboarding_quick_check.sql` adds `profiles.current_level`, `level_source`, `target_score`, `preferred_topics` and `learning_goals.daily_goal_minutes`. It reuses `learning_purpose`, `onboarding_completed_at`, session `session_kind` and assessment `raw_output`. The profile RPC supports drafts and validates owned completed quick checks before deriving CEFR; its former unconditional-completion signature is removed. No new tables are introduced.

The implemented database currently has two sources:

- The seven question-bank tables predate the checked-in migration history. Their live REST/OpenAPI shape is recorded in [the generated question-bank snapshot](question-bank-schema-snapshot.md).
- SQL files in `supabase/migrations/`, applied in filename order, are authoritative for practice sessions, learner progress, vocabulary practice, Storage, RLS, and RPC additions.

Current migration set (filename order):

| Migration | Adds / changes |
| --- | --- |
| `202608070001_ielts_speaking_mvp.sql` | Speaking MVP tables, Storage bucket, session/answer/job RPCs, RLS |
| `202608070002_fix_create_session_ambiguity.sql` | Clarify IELTS create RPC signature |
| `202608080001_ielts_part_distribution.sql` | IELTS create takes ordered `uuid[]`; Part 1/1/2/3/3 validation |
| `202608210001_learning_profiles_progress.sql` | Profiles/progress/XP; session owner XOR; GENERAL mode columns |
| `202608210002_learner_onboarding_rpc.sql` | `upsert_learner_onboarding` |
| `202608210003_general_practice_sessions.sql` | First General create RPC |
| `202608210004_retry_failed_jobs_atomic.sql` | `retry_failed_processing_jobs` |
| `202608210005_general_assessments.sql` | `session_assessments.assessment_mode` IELTS/GENERAL |
| `202608210006_learner_xp_total.sql` | XP total + topic history/availability RPCs |
| `202609120001_topic_practice_question_count.sql` | `topics.difficulty_level`; flexible General `question_count` 1–20 |
| `202609120002_topic_difficulty_seed.sql` | Seed General topic difficulties by slug |
| `202609130001_vocabulary_practice.sql` | Vocabulary items/sessions/reviews + `create_vocabulary_session` |
| `202609270001_pronunciation_practice.sql` | Pronunciation sessions/items/attempts + atomic create, register, and complete RPCs |
| `202610250001_vocabulary_learning_v2.sql` | V2 discriminator, linked sessions, persisted stages, Context results, history and transactional orchestration RPCs; no new tables |
| `202610270001_vocabulary_learning_skip_pronunciation.sql` | `mutate_vocabulary_learning_session` accepts `p_answer = 'SKIP'` on a Pronounce advance |
| `202610270002_tts_cache_bucket.sql` | Private `tts-cache` Storage bucket for shared fixed-content TTS audio |
| `202612020001_ielts_test_sets.sql` | `ielts_test_sets`, `ielts_test_set_groups`, `practice_sessions.test_set_id`; seeds T01–T05; IELTS create takes `p_test_set_id` |
| `202612020002_admin_ielts_test_sets.sql` | Audited admin RPCs to save, publish/hide and delete IELTS test sets |
| `202612030001_ielts_new_questions_draft.sql` | Questions created by the IELTS set form start DRAFT (the live status check has no REVIEW) |

**How migrations are applied.** Migrations are pasted into the Supabase Dashboard SQL Editor in filename order. The project has never used `supabase db push`, so `supabase_migrations.schema_migrations` does not exist. Do not create it or run `migration repair` for a single file: the CLI would then treat every earlier migration as unapplied. Adopting the CLI later needs a one-time repair that marks every existing file as applied. The CLI is not installed globally; call it as `npx supabase@<version>`.

The repository cannot recreate the question bank from migrations alone. A new environment needs the existing question-bank schema/data or a baseline migration that has not yet been added. Generated snapshots are read-only diagnostics and may lag until `npm run db:schema` is run against the intended project.

## Implemented Tables

### Question bank

- `practice_modes`: IELTS, TOEIC, and General mode metadata.
- `question_types`: mode-specific formats and default timing.
- `topics`: topic taxonomy; General topics may carry `difficulty_level` (`BEGINNER` \| `INTERMEDIATE` \| `ADVANCED` \| null) plus `created_at` / `updated_at` from later migrations.
- `question_groups`: shared context and grouped questions.
- `questions`: versioned prompts, status, difficulty, timing, and configuration.
- `question_prompt_items`: ordered cue-card or prompt bullets.
- `question_assets`: optional text or Storage-backed stimuli.

### Speaking practice MVP

- `practice_sessions`: exactly one owner among the authenticated user, a `guest_session_id` (24-hour `guest_sessions` row) and the legacy `guest_token_hash` (rows before 2026-11-16, purged after 24 hours), `mode` `IELTS` \| `GENERAL`, configurable `question_count` (1–20; IELTS create still fixes 5), optional `topic_id` / `difficulty_level`, `test_set_id` for IELTS sessions created since 2026-12-02, lifecycle status, and completion time.
- `session_questions`: ordered question IDs plus immutable JSON prompt snapshots.
- `user_answers`: one uploaded answer per session question, Storage metadata, duration, size, status, and idempotency key.
- `transcripts`: one original provider transcript per answer.
- `processing_jobs`: durable `STT` and `ASSESSMENT` work, attempts, locks, retry time, and sanitized errors.
- `session_assessments`: one structured assessment per completed speaking session; `assessment_mode` distinguishes IELTS vs GENERAL.

### Learner profile and progress

- `profiles` and `learning_goals` store learner metadata and one daily answer target per user.
- `daily_progress`, `xp_events`, and `user_streaks` hold learner-local answer counts with a per-day target snapshot, an idempotent XP ledger, and goal-based streak state. AI role-play adds `CONVERSATION` XP events (linked through `xp_events.conversation_session_id`) and credits learner turns to `daily_progress` when a finished session is assessed. `get_weekly_leaderboard` sums `xp_events` from Monday 00:00 Vietnam time for learners with `profiles.show_on_leaderboard` (default true). It returns display names, ranks and XP for the top 10 and the viewer's neighbourhood, never user IDs, and only `service_role` may call it.
- Learners can read only their own profile, goal, progress, streak, and XP rows. Profile and goal writes go through the ownership-checking onboarding RPC; client roles cannot directly update them or write progress and XP rows.

### Vocabulary practice (parallel to speaking)

Migration `202609130001_vocabulary_practice.sql` adds a flashcard domain that does **not** reuse `practice_sessions`, audio Storage, STT, or the worker:

- `vocabulary_items`: content bank keyed to existing General `topics`; fields include `word`, `meaning_vi`, nullable `definition_en`, `example_sentence`, nullable `pronunciation_ipa`, `level` (`BEGINNER` \| `INTERMEDIATE` \| `ADVANCED`), `status` (`DRAFT` \| `ACTIVE` \| `ARCHIVED`), optional provenance (`source`, `source_ref`) with a unique pair for idempotent import.
- `vocabulary_sessions`: authenticated-only sessions (`user_id`), `topic_id`, `level`, `item_count` (1–20), `status` (`IN_PROGRESS` \| `COMPLETED`), `completed_at`.
- `vocabulary_session_items`: ordered items with immutable `snapshot` jsonb (`word`, meanings, example, IPA, `level`, `first_letter_hint`).
- `vocabulary_reviews`: one self-review per session item (`REMEMBERED` \| `NOT_REMEMBERED`) and `reviewed_at`.

All four vocabulary tables have RLS enabled with no client write policies; the Next.js server uses the service role after cookie auth, matching the speaking MVP posture.

Offline import scripts under `scripts/vocabulary/` prepare JSONL and upsert into `vocabulary_items`; embeddings are used only during mapping, not at runtime.

`vocabulary_items.cefr_level` (`202611010001_vocabulary_cefr_level.sql`) is an unverified, AI-estimated label filled by `npm run vocabulary:cefr`. It is independent of `level` since `202611010002_vocabulary_cefr_independent.sql`, because `level` comes from the topic. It is display-only for now; `level` still drives selection.

### Pronunciation practice

Migration `202609270001_pronunciation_practice.sql` adds an authenticated-only word-pronunciation domain parallel to the speaking and vocabulary sessions:

- `pronunciation_sessions` records owner, topic, level, item count, lifecycle, and an optional owned completed source session for weak-word retries.
- `pronunciation_session_items` stores ordered vocabulary references plus immutable word, IPA, Vietnamese meaning, and level snapshots.
- `pronunciation_attempts` stores private upload metadata, idempotency, processing state, provider-neutral normalized results, raw provider results, bounded sanitized errors, and processing/completion/failure timestamps. Multiple attempts are allowed per item; reads select the newest completed attempt so a later failure cannot replace a successful result.

All three tables have RLS enabled with no client policies. Trusted server routes authenticate the learner before using the service-role repository. Standard sessions default to 10 items; session creation accepts 1–20 unique ACTIVE vocabulary items for one General topic and level and requires nonblank IPA. A weak retry session is linked to its owned completed source and may contain only source items whose latest completed result has overall accuracy below 80, a syllable below 70, or a missing/extra syllable.

The broader entities described in [the target data model](../specs/target-data-model.md), including rubric versions, speech metrics, criterion-level results, mock tests, and spaced-repetition scheduling, are not implemented.

## Database Functions

- `upsert_learner_onboarding(...)` verifies the request JWT owner, validates profile fields and the IANA timezone, and atomically upserts the learner profile and its daily answer goal.
- `guest_sessions`: `token_hash` (SHA-256 of the HttpOnly cookie token, unique), `status` ACTIVE / EXPIRED / PURGING, `expires_at` = created + 24 h. Purged by the worker, audio first (see [Guest sessions](practice-session-flow.md#guest-sessions)).
- `create_ielts_practice_session(token_hash, question_ids[], user_id, guest_session_id, test_set_id)` validates exactly one user or guest-session owner (`token_hash` must be null), a PUBLISHED test set, and five unique active IELTS questions in Part 1/1/2/3/3 order taken from that set's clusters (see [IELTS test sets](ielts-test-sets.md)), then creates the session and prompt snapshots atomically.
- `create_general_practice_session(user_id, topic_id, question_ids[])` validates one authenticated learner's unique active General questions for the requested topic (1–20), copies topic `difficulty_level` onto the session, and creates owned session + immutable prompt snapshots.
- `create_vocabulary_session(user_id, topic_id, level, item_ids[])` validates an authenticated learner, an active General topic, and unique ACTIVE vocabulary items for that topic+level (1–20), then creates the session and ordered item snapshots atomically.
- `create_pronunciation_session(user_id, topic_id, level, item_ids[], source_session_id)` validates 1–20 unique IPA-ready items and atomically creates an owned session and immutable snapshots; source-linked retries additionally enforce owned weak-item membership.
- `register_pronunciation_attempt(...)` validates owned in-progress membership and atomically registers idempotent private-upload metadata.
- `complete_pronunciation_attempt(...)` persists normalized and raw provider results atomically, then marks the session complete once every session item has at least one completed attempt.
- `register_practice_answer(...)` validates session-question membership and atomically creates an answer with its STT job.
- `claim_processing_job(worker_id)` atomically claims an eligible job with `FOR UPDATE SKIP LOCKED`.
- `retry_failed_processing_jobs(...)` requeues failed jobs under service role.
- `record_answer_progress(answer_id)` records answer XP and learner-local goal/streak transitions from durable owner/session data.
- `complete_session_rewards(session_id)` awards completed-session and first-General-topic XP from durable session/assessment data.
- `get_learner_xp_total(user_id)` aggregates the append-only XP ledger.
- `get_learner_topic_history(user_id)` and `get_general_topic_availability()` return grouped learner history and active question availability for catalog/dashboard reads.

`upsert_learner_onboarding` is executable by `authenticated` and verifies that `auth.uid()` matches its requested owner. Speaking create/progress/job RPCs, `create_vocabulary_session`, and all pronunciation RPCs revoke execution from `public`, `anon`, and `authenticated`; only the service role may execute them after the server has authenticated and authorized the request.

## Storage

Migration `202608070001_ielts_speaking_mvp.sql` creates the private `speaking-answers` bucket with a 25 MB object limit and supported WebM, MP4, and OGG MIME types. Answer paths follow:

```text
sessions/{sessionId}/answers/{answerId}.{extension}
```

The browser uploads through the authorized Next.js route rather than receiving the service key or direct unrestricted Storage access. Result playback fetches an authorized Next.js endpoint; that endpoint verifies answer/session membership and proxies the private object. The worker downloads objects with the service role.

Migration `202610270002_tts_cache_bucket.sql` creates the private `tts-cache` bucket (MP3 only, 5 MB limit). It holds TTS audio for fixed bank text only: vocabulary words, ACTIVE IELTS/General question prompts, and role-play openings. Objects live at `v1/<2 hex>/<sha256>.mp3`. The hash covers model, voice, speed, instructions, format and text, so changing any of them misses the cache instead of serving stale audio. Only the service role reads and writes it. Learners receive audio through `GET /api/tts`, never by direct Storage access. Per-learner AI text is never written there. `npm run tts:prebuild -- --dry-run` reports counts and an estimated cost; without the flag it generates whatever is missing.

Pronunciation attempts reuse the private `speaking-answers` bucket with a route-enforced 10 MiB limit and paths under `users/{userId}/pronunciation/sessions/{sessionId}/attempts/{attemptId}.{extension}`. The database stores the authoritative bucket/path metadata. Attempt creation is idempotent per session item and client key, and Azure scripted analysis runs only after Storage upload and an atomic `UPLOADED` to `PROCESSING` claim. Explicit retry reuses the same object and attempt for `FAILED` attempts or `PROCESSING` attempts stale for at least five minutes; it never creates a replacement object.

Successful word-pronunciation completion stores both the provider-neutral V2 result and the server-only Azure JSON used to derive it. General transcripts store only normalized Azure results and local metrics in existing `provider_metadata`; no migration is required. Historical Lingolix V1 JSON remains readable. Learner-facing responses expose only normalized, score-free projections. Provider bodies, audio bytes, credentials, and raw provider errors are not logged or returned.

## Security Notes

- MVP business tables (speaking and vocabulary) have RLS enabled and are accessed through trusted server code with the service role.
- Guest ownership (IELTS and Quick Check) is enforced in route handlers: the HttpOnly `speakora_guest` cookie is hashed and looked up in `guest_sessions`, which must be ACTIVE and unexpired, then compared with `practice_sessions.guest_session_id`.
- The raw guest token lives only in the HttpOnly cookie; it is never stored, logged, put in a URL or readable by page scripts.
- Vocabulary sessions require an authenticated Supabase user; there is no guest vocabulary path.
- `SECRET_KEY`, `OPENAI_API_KEY`, audio contents, and bearer tokens must not be logged or exposed to client bundles.
- Future authenticated direct-table access must add explicit user policies instead of weakening the current service-only posture.

## Schema Workflow

After applying migrations to the intended Supabase project:

```powershell
npm run db:schema
```

The exporter intentionally reads only the seven question-bank tables and their row counts. It is a diagnostic snapshot, not a migration or complete dump of speaking, vocabulary, constraints, functions, policies, or Storage configuration.

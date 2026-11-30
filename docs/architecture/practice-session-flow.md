# Practice Session Flow

## Session Creation

### IELTS

1. The demo UI posts `{ "mode": "IELTS", "questionCount": 5 }` to `POST /api/practice/sessions`.
2. The server uses the authenticated Supabase user as owner when available. An anonymous visitor is owned through a 24-hour guest session (`guest_sessions`, see [Guest sessions](#guest-sessions)): the raw token is an HttpOnly cookie, and only its SHA-256 is stored. A guest may create the IELTS test and the Quick Check only, at most three sessions per guest session.
3. The selection module chooses two Part 1, one Part 2, and two Part 3 questions in that order. It prefers Part 3 questions sharing the Part 2 group, topic, or imported test-set code, then safely falls back to unrelated active Part 3 questions.
4. `create_ielts_practice_session` revalidates the five selected IDs and their order, then creates the session and versioned prompt snapshots in one transaction.
5. Ordered question DTOs return to the browser. Guest sessions keep the session id and questions (never a token) in `sessionStorage` for refresh recovery; authenticated sessions use the existing auth cookie and appear in `/history`.

### Authenticated General (topic-based)

1. The learner UI posts `{ "topicId": "<uuid>", "questionCount": 5 }` (or omits `questionCount` to default to five) to `POST /api/practice/sessions`.
2. The server verifies the authenticated user and loads active General questions for the requested topic only. It does not borrow questions from other topics.
3. The selection module picks `questionCount` unique questions from that topic, preferring unseen questions and then least-recently answered ones.
4. `create_general_practice_session(user_id, topic_id, question_ids[])` revalidates the topic and selected IDs, stores `practice_sessions.question_count`, copies `topics.difficulty_level` onto the session when present, and creates immutable prompt snapshots in one transaction.
5. If the topic has fewer active questions than requested, the API returns HTTP `400` with a clear message.

General sessions accept `questionCount` from 1 to 20. IELTS sessions still require exactly five questions because of the fixed Part 1/1/2/3/3 structure.

The question list cannot change during the session even if question-bank records are edited later.

The session close control returns signed-in IELTS learners to `/dashboard`,
including before starting a session. General sessions return to their topic.
Guest demos retain their local reset action, and onboarding checks retain their
explicit exit callback.

## Per-Question Interaction

Onboarding Quick Speaking Checks reuse authenticated General sessions with `session_kind = 'QUICK_CHECK'`. A deterministic selection uses three active original bank questions in one preferred topic: beginner warm-up, intermediate topic question, then a curated opinion question. The worker reuses STT/assessment jobs but skips Azure pronunciation assessment and rewards; a separate compact JSON schema stores `estimated_cefr`, `feedback` and `recommendation` in `raw_output`, with no numeric band. Onboarding resumes from an owner-authorized `?check=<session-id>` URL. Completion remains a separate profile operation so failed jobs or draft saves cannot complete unknown-level onboarding.

1. The browser displays `Question n/5` and calls `GET /api/tts?kind=question` with the session and session-question IDs (guests are identified by their cookie). A failed load offers "Thử nghe lại".
2. The API validates the authenticated owner or the guest session from the cookie, reads the authorized prompt snapshot, and generates MP3 audio through the AI gateway.
3. The browser attempts autoplay and exposes a manual play fallback if browser policy blocks it. It prefetches the next question audio.
4. A microphone button starts `MediaRecorder`; pressing it again stops recording.
5. The browser uploads WebM/Opus, MP4, or OGG audio with duration and an idempotency UUID.
6. The server validates ownership, type, and the 25 MB size limit, uploads the object, then calls `register_practice_answer` to create the answer and STT job atomically.
7. On HTTP `202`, the browser advances immediately. STT continues independently.

If upload fails, the browser retains the blob and idempotency key so the same answer can be retried without recording again.

## Background Processing

The worker calls `claim_processing_job`, which uses `FOR UPDATE SKIP LOCKED` to atomically claim one eligible job. Stale running jobs become claimable after five minutes.

For an `STT` job, the worker:

1. marks the answer `TRANSCRIBING`;
2. downloads the private audio object;
3. calls the configured transcription model in English;
4. for ordinary General sessions, converts the same audio to PCM WAV and runs Azure unscripted pronunciation assessment without reference text, then stores only the normalized result under `transcripts.provider_metadata.pronunciation`;
5. upserts the original transcript and marks the answer `TRANSCRIBED`;
6. enqueues one `ASSESSMENT` job after all session answers are transcribed (`practice_sessions.question_count`).

Each criterion of a General or IELTS assessment (fluency and coherence, lexical resource, grammatical range and accuracy) also carries a conservative CEFR `level` (A1–C2), estimated from the transcripts only (prompt versions `general-session-v2` and `ielts-session-v4`). The worker rejects new output without it (`requireLevels`); results stored before 2026-11-19 are read without it. The profile's skills radar uses these levels.

General pronunciation analysis is supplemental and fail-soft: a missing key, conversion/provider error, timeout, empty transcript, or invalid response does not fail STT or the session assessment. Azure uses phoneme granularity, IPA and en-US prosody; answers up to the existing 60-second recording limit use continuous recognition. A retried STT job reuses valid Azure V2 or historical Lingolix V1 metadata. IELTS remains transcript-only. The General result UI shows qualitative clarity, fluency, prosody, pace and hesitation feedback plus at most three ranked practice words; it never shows Azure numeric scores. Its layout (`src/components/practice/general-result.tsx`) opens with a summary, one next action and three count tiles, then shows each answer's transcript with the criterion example quotes highlighted and the practice words marked; tapping a word plays a model pronunciation through the browser's speech synthesis, not stored audio. Delivery, per-syllable, criterion, coaching and reward details are collapsed below. WPM uses recognized word count and recorded duration; long pauses use word timing gaps of at least 800 ms, while fillers and adjacent repetitions use bounded local rules.

For an `ASSESSMENT` job, it orders all question/transcript pairs, sends one prompt through the Responses API with a strict JSON schema, validates the result again, saves the session assessment, and marks the session complete. The assessment explicitly does not claim to evaluate pronunciation from transcripts.

Jobs retry up to three attempts with exponential backoff. A terminal failure marks the related answer or session failed; `POST /api/practice/sessions/:sessionId/retry` resets failed jobs without requiring another upload.

## Status and Result APIs

| Endpoint | Behavior |
| --- | --- |
| `GET .../status` | Returns per-answer state, completed/failed counts, and assessment state. |
| `GET .../result` | Returns HTTP `202` while processing, then the structured assessment and ordered answer review data. |
| `GET .../answers/:answerId/audio` | Authorizes the authenticated owner or the guest session and proxies bytes from private Storage. |
| `POST .../retry` | Requeues terminally failed jobs for the authorized session. |

The processing screen polls every three seconds. IELTS renders the AI-estimated band and its existing feedback/review layout, and discloses that pronunciation is unavailable. General renders a learner-facing hero with three qualitative statuses, exactly one priority action, up to three collapsed weak-word disclosures, readable delivery insights, concise language coaching, a useful phrase and compact rewards. The worker appends only compact pace/pause/filler/repetition and fluency/prosody labels to the General GPT input; pronunciation and weak-word feedback remain deterministic Azure projections. Questions without audio metadata remain in coverage counts.

## Important Failure Boundaries

- The Next.js request never runs STT or assessment as fire-and-forget work.
- The answer and initial job are created in one database RPC transaction after Storage upload.
- If registration fails, the API removes the newly uploaded object.
- Repeated submissions with the same idempotency key return the existing answer.
- AI keys and the Supabase service role never reach the browser.

## Word-level Pronunciation Practice

`/pronunciation` is a separate authenticated mode, linked from the dashboard and main navigation. Server pages load IPA-ready topic availability and owner-scoped session DTOs. The learner selects a topic, level, and 1–20 words (default 10), then practices each immutable word/IPA snapshot.

The card offers authorized word TTS, MediaRecorder capture (WebM/Opus, MP4, or OGG), local playback/re-recording, and explicit submission. Capture stops at 60 seconds. Local streams and object URLs are released on re-record, item change, and unmount. Upload failures preserve the local blob and idempotency key; expired authentication uses the existing in-page sign-in dialog. Leaving the page loses an unsent local recording.

Successful submissions reload the owned session before enabling Next, including idempotent responses containing only an attempt ID/status. Failed or processing responses carrying an attempt ID offer explicit stored-audio retry and result checking; there is no automatic provider retry. The API enforces the five-minute stale-processing retry threshold. Resuming a saved session selects the first item without a successful result. Progress represents completed items, so the final prompt remains below 100% until its successful result returns; the UI then locks recording, briefly animates progress to completion, and automatically opens the summary. The final summary reports the latest successful scores and offers a new weak-word session using `{ selection: "WEAK", sourceSessionId }`.

Feedback consumes only normalized syllable data. Letter segments concatenate into the original heading only when conservative case-normalized spelling alignment succeeds and there are no missing/extra segments. Otherwise the word stays intact and segments appear separately. Keyboard-focusable segments expose accuracy, expected/detected IPA, and missing/extra flags; score bands also use different underline styles. Weak-practice selection follows domain rules (overall below 80, any syllable below 70, or missing/extra), which is broader than the overall WEAK score band (below 70).

The setup uses topic chips, native level radio cards, word-count presets and a custom 1–20 count, retaining the same availability validation and session creation flow. A responsive two-column layout includes an estimated duration and an illustrative pronunciation preview. Its explicit listen button uses browser speech synthesis with an unsupported/error fallback; it does not call the session TTS endpoint or pronunciation provider. The preview is not assessment data.

The UI uses semantic CSS tokens, a maximum 720px session card, responsive controls, and reduced-motion overrides; the setup alone has a wider layout. Local tests and builds do not verify deployed migrations, real microphone behavior, browser voices, or live TTS/analysis/Storage integration.

## Screen layout

`PracticeSession` (topic practice, IELTS, Quick Check, guest demo) uses the shared A5 session frame. Inside the app shell it fills one viewport:

- The top row shows the exit, "Câu x / n · topic" and progress dots. The dots are exposed as a progressbar of answers sent.
- The body scrolls and holds the teal question bubble (IELTS adds its part), the review audio and the lined "Bạn vừa nói" transcript, the processing card or the result view.
- The side panel shows topic words, context and answered questions. IELTS shows its examiner and info cards there instead.
- The always-visible action bar holds the recording deck (knob, label, timer) or Ghi lại / Gửi câu trả lời.

Outside the shell (guest demo, guest Quick Check, onboarding) the frame falls back to normal page flow.

## Guest sessions

Implemented 2026-11-16 ([plan](../plans/2026-11-16-guest-quick-check.md)); covers UC-08, UC-09 3a/3c, Bảng 53 and NFR-06 of the graduation report.

- **Identity.** `resolveSessionPrincipal` (`src/modules/practice/auth.ts`) returns the signed-in user first, so a leftover guest cookie never mixes guest results into an account. Otherwise the `speakora_guest` cookie (HttpOnly, SameSite=Lax, Secure in production, 24 h) must point at an ACTIVE `guest_sessions` row whose `expires_at` has not passed. The cookie is set only by `POST /api/practice/sessions` when a guest without a valid cookie starts a session (`src/modules/guest/`).
- **Ownership.** `practice_sessions.guest_session_id` owns guest sessions; `authorizeSessionRecord` matches it. Rows from before this change (`guest_token_hash`) match nobody and are removed by cleanup.
- **Limits.** `claim_guest_session_slot` runs inside both session-creating functions: an expired or purging guest raises `GUEST_EXPIRED` (401), a fourth session `GUEST_LIMIT` (429), and a guest topic practice `GUEST_NOT_ALLOWED`.
- **Expiry.** Routes answer 401 with "Phiên dùng thử đã hết hạn…" when a guest cookie no longer resolves (answers, status, result). The worker checks the owner before each AI call and before each write; an expired guest job is marked FAILED `GUEST_EXPIRED` without retry (`src/worker/processors.ts`).
- **Cleanup.** Every 10 minutes the worker runs `runGuestCleanup` (`src/worker/guest-cleanup.ts`); `npm run guest:purge` runs one pass by hand. It marks expired guest sessions PURGING (`begin_guest_purge`), deletes their answer audio from Storage, then deletes the guest session (practice sessions and children cascade). A Storage error keeps the rows for the next pass. Legacy `guest_token_hash` sessions older than 24 hours are removed the same way.
- **Pages.** `/quick-check` is the public guest Quick Check (intro, topic choice among topics with a Quick Check set, then `PracticeSession`). Its result says it is kept 24 hours and is not moved into an account. The sign-in page links to it and to `/demo/speech`.

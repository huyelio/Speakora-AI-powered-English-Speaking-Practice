# Current Architecture Overview

## System Shape

Speakora is currently a TypeScript modular monolith with two runtime processes:

```mermaid
flowchart LR
    B[Browser] --> N[Next.js application]
    N --> P[(Supabase PostgreSQL)]
    N --> S[Supabase Storage]
    N --> O[OpenAI TTS]
    W[TypeScript worker] --> P
    W --> S
    W --> O2[OpenAI STT and assessment]
```

- The Next.js 15 App Router application serves the UI and HTTP APIs.
- Supabase PostgreSQL stores the question bank, speaking practice sessions, vocabulary practice content/sessions, learner progress, answers, transcripts, jobs, and assessments.
- The private `speaking-answers` Supabase Storage bucket stores recorded answers.
- A long-running Node.js worker claims durable jobs from PostgreSQL and performs STT and assessment.
- OpenAI calls are server-side and accessed through a shared provider abstraction.

There is no separate FastAPI service, Redis queue, or Python worker in the implemented repository.

## Entry Points

| Path | Responsibility |
| --- | --- |
| `src/app/page.tsx` | Redirects unauthenticated visitors to sign-in and authenticated learners to onboarding or the dashboard. |
| `src/app/onboarding/page.tsx` | Requires an authenticated session and collects the initial learner profile and daily answer goal. |
| `src/app/(learn)/dashboard/page.tsx` | Shows authenticated daily progress, streak, XP, recommendations, and recent activity. |
| `src/app/(learn)/explore/page.tsx` | Lists available General English topics with URL-backed search and level filters. |
| `src/app/(learn)/history/` | Lists owned sessions and reuses the authorized result/audio experience for detail. |
| `src/app/(learn)/profile/page.tsx` | Edits learner settings/goals, shows progress totals, and summarizes four skills from the latest completed owned General session. |
| `src/app/(learn)/vocabulary/` | Topic-first vocabulary hub. Topic cards show V2 word-state progress. `/vocabulary/topics/[slug]` offers one primary V2 action chosen from state (resume, learn the next six, or review mastered words) and secondary flashcard and pronunciation sessions. `/vocabulary/[sessionId]` keeps the flashcard session. Old `?mode=` and `?topic=` links redirect to the topic page. |
| `src/app/(learn)/pronunciation/` | Authenticated word/IPA practice: topic selection, recording, normalized syllable feedback, saved-session resume, and weak-word practice. |
| `src/app/demo/speech/page.tsx` | Client-side five-question practice state machine, recording, upload, polling, and results. |
| `src/app/api/practice/sessions/route.ts` | Creates sessions for the signed-in user, or for a 24-hour guest session (cookie) when nobody is signed in: guests may start the IELTS test and the Quick Check only. All use fixed question snapshots. |
| `src/app/api/practice/sessions/[sessionId]/` | Uploads answers, returns status/results, and retries failed jobs. |
| `src/app/api/vocabulary/sessions/` | Creates vocabulary sessions, loads items, and saves Remembered/Not remembered. |
| `src/app/api/pronunciation/` | Creates and loads owned word-pronunciation sessions, synthesizes authorized snapshot words, analyzes private attempts, and explicitly retries failed or stale attempts. |
| `src/app/api/tts/route.ts` | The only TTS endpoint: `GET ?kind=vocabulary\|pronunciation\|question\|conversation&session=&item=`. It authorizes the item (guests: IELTS questions only). Fixed bank text (words, question prompts, role-play openings) comes from the private `tts-cache` bucket and is browser-cacheable. AI role-play replies stream with `no-store` and are never cached. OpenAI calls time out after 10s with a 504. Logic lives in `src/modules/tts/`. |
| `src/app/api/questions/random/route.ts` | Legacy/demo random-question endpoint supporting IELTS, TOEIC, and General modes. |
| `src/app/api/demo/speech/route.ts` | Legacy synchronous TTS/STT demo endpoint. It is not used by the five-question background flow. |
| `src/worker/index.ts` | Polling worker for `STT` and `ASSESSMENT` jobs. |
| `src/app/admin/`, `src/app/api/admin/` | Admin area for users with the `ADMIN` role: dashboard, question bank (list, edit, hide, CSV import with preview) and audit log. See [Admin area](admin.md). |

## Module Boundaries

Vocabulary Learning V2 adds `/vocabulary-learning`, `/api/vocabulary-learning/sessions`, and `src/modules/vocabulary-learning/` as an orchestration layer over the existing vocabulary and pronunciation domains. See [Vocabulary Learning V2](vocabulary-learning-v2.md) for the flow, state rules and persistence contract.

- `src/modules/practice/`: shared DTOs, session authorization, and Supabase repositories. `src/modules/guest/`: the guest cookie and guest sessions.
- `src/modules/vocabulary/`: vocabulary session create/load, self-reviews, topic availability, and item selection.
- `src/modules/dashboard/`: bounded dashboard aggregation, opaque history pagination, and safe learner-facing DTOs.
- `src/modules/admin/`: admin role checks (`adminRequest`), question editing/import, statistics and the audit log. Writes go through audited RPCs.
- `src/modules/audio/`: upload size and MIME validation.
- `src/modules/pronunciation-analysis/`: Azure scripted/unscripted pronunciation assessment, PCM WAV conversion, simple speech metrics, and versioned provider-neutral results.
- `src/modules/pronunciation-practice/`: owned session/attempt persistence, scoring, idempotent processing, and retry coordination.
- `src/components/pronunciation/`: learner start/session/summary UI and provider-neutral client helpers. `src/components/audio/` owns the separate MediaRecorder lifecycle used here.
- `src/modules/ai-gateway/`: `TextToSpeechProvider`, `SpeechToTextProvider`, `AssessmentProvider`, and the OpenAI implementation.
- `src/lib/supabase/`: validates server environment and constructs public/admin Supabase clients plus request-scoped cookie-backed authentication clients.
- `supabase/migrations/`: creates the implemented schema, Storage bucket, RPC transactions, RLS, and job-claiming function.

Route handlers validate transport input and delegate shared operations to these modules. The worker reuses the AI gateway but creates its own service-role Supabase client because it runs outside Next.js.

## Runtime and Deployment

Development output uses `.next-dev`; production build/start use `.next`.
This prevents a verification build from overwriting chunks served by an active
development server.

Run the web application and worker as separate long-running processes from the same repository:

```powershell
npm run dev
npm run worker
```

Production requires applying all SQL migrations, configuring server-only environment variables, deploying Next.js, and keeping at least one worker process alive. The browser requires localhost or HTTPS for microphone access.

Shared server Supabase clients retry failed network reads at most twice with a
short backoff. This covers GET/HEAD and the three dashboard/topic read RPCs
(`get_general_topic_availability`, `get_learner_topic_history`, and
`get_learner_xp_total`). Writes and HTTP/database error responses are not retried.
Dashboard/topic aggregation errors retain the failing query errors as server-side
causes rather than replacing unavailable data with empty learner progress.

Cookie-backed authentication clients use the same bounded network read retries.
Only missing or rejected sessions are treated as signed out. Temporary Auth
failures (including network failures, rate limits and server errors) do not
redirect learners to sign-in: middleware returns a non-cacheable 503 with a
reload message, while server-side verification propagates an error. Token
refresh POSTs are not replayed by the shared fetch wrapper.

## Current Scope

Learner needs now support multiple selections through
`profiles.learning_purposes` (migration `202610220001_multiple_learning_needs.sql`).
The existing single `learning_purpose` remains a compatibility value; IELTS is
preferred there when selected. Profile and onboarding share checkbox controls.
Selecting IELTS alongside any other need requires a target band; omitting IELTS
clears the band. The extended onboarding RPC saves the array atomically with
the other preferences and backfills preexisting single selections.

The shared preference form filters unsupported legacy free-text goals when
initializing checkbox selections. If none remain, it uses the supported primary
goal or the existing General communication default. This prevents invisible
legacy selections from blocking profile saves under strict API validation;
stored data changes only when the learner saves the form.

Implemented scope includes guest and authenticated IELTS sessions plus cookie-backed learner authentication, onboarding, prepared-topic General English practice, mode-specific assessment, progress rewards, personalized recommendations, dashboard, history, and profile editing. Signed-in IELTS sessions are user-owned and appear in the existing history; anonymous sessions are owned by a 24-hour guest session. Main navigation links Home, Vocabulary, Pronunciation, Topic Conversation, IELTS, and Profile; history remains linked from dashboard/profile. The shared learner header exposes logout through the existing Supabase server action. Light/dark selection uses existing CSS tokens, follows system preference initially, and persists locally. Dashboard includes a local SVG illustration. TOEIC remains unavailable and has no home card; `/demo/speech` (guest IELTS) and `/quick-check` (guest Quick Check) are linked from the sign-in page.

Profile includes a four-axis English Skills radar for Lưu loát (fluency and coherence), Từ vựng (lexical resource), Ngữ pháp (grammatical range and accuracy) and Phát âm (pronunciation). Each axis shows the CEFR level of that criterion from the most recent of the learner's last five graded General or IELTS speaking sessions that carries one (`src/modules/profile/english-skills.ts`); the AI assessment returns a per-criterion `level` since 2026-11-19, and results graded earlier have none. Quick Check is left out because it gives only one overall level. Phát âm comes from General sessions only (IELTS answers are not analyzed by Azure): the mean Azure accuracy of the analyzed answers is mapped to CEFR by the app's own thresholds (<40 A1, <55 A2, <70 B1, <80 B2, <90 C1, else C2; `pronunciationLevel` in `src/modules/practice/pronunciation-feedback.ts`). It is a rough estimate, not an official mapping, and only the level is shown, never the score. An axis without a level shows "Chưa có đánh giá"; its center position is a rendering fallback, not a measured zero. A failed read is shown as unavailable rather than as missing learner history. The existing detailed skill cards continue to reuse the latest completed ordinary General assessment and stored audio feedback, showing qualitative remarks rather than numeric skill scores. Onboarding and Profile share CEFR choices, ten multi-select learning needs (stored in `learning_purposes`, with a legacy `learning_purpose` compatibility value), an IELTS-only target band, daily minutes and existing topic preferences. Timezone is detected automatically. Legacy difficulty and answer-based XP/streak calculations remain unchanged; daily minutes are a preference, not tracked study time.

Onboarding offers a three-question Quick Speaking Check using the existing practice pipeline. Unknown-level learners must finish it; self-selected CEFR learners may skip. The compact result estimates CEFR from transcripts and gives short feedback/recommendation, without pronunciation analysis or scores. Check sessions are excluded from ordinary practice history, topic counts, rewards and skill recommendations. Development-only Profile reset clears only `onboarding_completed_at`; both API and repository block it in production.

General results project stored Azure metadata, plus locally calculated WPM, long pauses, conservative filler matches and adjacent repetitions, into a score-free presentation DTO with analysis coverage and at most three ranked unique words. Azure numeric scores remain internal. Stored Lingolix V1 results remain readable for historical sessions.

The General-only result layout presents completion and existing feedback first, followed by pronunciation, criteria, grouped coaching, a useful phrase, compact rewards and closed answer-review disclosures. Pronunciation self-practice is an inline reading guide, not a new recording or assessment flow. Existing authorized audio is fetched only on explicit playback. IELTS retains its prior result layout and transcript-only pronunciation disclosure.

# Guest Quick Check (UC-08) and 24-hour guest sessions

Status: implemented 2026-11-16; migration applied 2026-11-18. Checked against the live project through the API on 2026-11-18: guest Quick Check 201 with an HttpOnly, SameSite=Lax, 24-hour cookie and no token in the body; only the SHA-256 stored; the session owned by the guest session; 404 without the cookie; topic practice refused (401); the cookie reused; the fourth session refused (429 `GUEST_LIMIT`); after moving the guest session into the past, 401 `GUEST_EXPIRED` on status and result; `npm run guest:purge` removed it and the 9 legacy guest sessions (0 kept for retry). Not checked: recording the three answers in a browser and the worker's 10-minute pass. Cleanup deletes rows through the table API filtered on `status = 'PURGING'` instead of a `purge_guest_session` function.

## Context

The graduation report says a guest (not signed in) can take the Quick Check and the IELTS Speaking test, and that guest data lives in a time-limited guest session:

- UC-08 (Bảng 13): actors "Khách, Người học"; a guest "có hoặc được cấp phiên khách hợp lệ"; alternate flow 5b refuses submit/read/retry once the guest session has expired.
- UC-09 3a: a guest is identified by a guest-session cookie.
- §4.1.1: guest data is "quản lý theo phiên có thời hạn, không tạo hồ sơ, lộ trình hoặc lịch sử tài khoản".
- Bảng 53 `guest_sessions`: `id`, `token_hash` (unique; the raw token only in an HttpOnly cookie), `status` ACTIVE / EXPIRED / PURGING, `created_at`, `expires_at` = created + 24 h.
- Bảng 36: `practice_sessions.guest_session_id` references `guest_sessions.id`.
- NFR-01 and NFR-06, and the data-integrity text after Bảng 61:
  - an expired guest is refused at once, even before cleanup runs;
  - the worker checks the expiry before the AI call and before saving a result;
  - cleanup marks PURGING, deletes audio files first and the rows after, and keeps the rows to retry if Storage fails;
  - the raw token is never stored in the database or put in a URL.

What the code does today:

- `POST /api/practice/sessions` creates a guest session only for IELTS (`/demo/speech`). Quick Check returns 401 without an account (`src/app/api/practice/sessions/route.ts`).
- Each guest practice session has its own random token. Its SHA-256 is stored in `practice_sessions.guest_token_hash`. The browser keeps the raw token in `sessionStorage` and sends it as `Authorization: Bearer` (`src/modules/practice/auth.ts`, `src/components/practice/practice-session.tsx`).
- There is no expiry, no `guest_sessions` table and no cleanup. Guest rows and audio stay forever.
- Nothing links to `/demo/speech`; a guest can only reach it by typing the URL.

Already in place and reused:

- every read and write of a practice session goes through `authorizeSession` / `authorizeSessionRecord`, so ownership is checked in one place;
- `complete_session_rewards` already gives a guest session no XP or streak;
- the profile only takes a Quick Check level from the signed-in user's own session (`getCheckedLevel` in `src/modules/profile/repository.ts`);
- the children of `practice_sessions` (questions, answers, transcripts, jobs, assessments) are deleted on cascade.

## Design

### Data (new migration `supabase/migrations/202611160001_guest_sessions.sql`)

- `guest_sessions`:
  - `id uuid pk`;
  - `token_hash text unique not null`;
  - `status text` ACTIVE / EXPIRED / PURGING;
  - `created_at`, and `expires_at` defaulting to `created_at + interval '24 hours'`;
  - RLS on, privileges revoked from anon and authenticated.
- `practice_sessions.guest_session_id uuid null references guest_sessions(id) on delete cascade`.
- The owner check becomes "exactly one of `user_id`, `guest_session_id`, `guest_token_hash`". `guest_token_hash` stays only for legacy rows (see "Legacy guest rows").
- `create_ielts_practice_session` and `create_general_practice_session` gain a `p_guest_session_id` parameter. Each session is owned by a user or by an ACTIVE, unexpired guest session, never both.
  - The general function stays limited to users, except for `QUICK_CHECK`. A guest can start a Quick Check, but not a normal topic practice.
  - Replacing the functions needs `drop function` of the old signatures in the same migration. The `*migration.test.ts` files that read these function bodies are updated with them.
- `purge_guest_session(p_id)` deletes one guest session whose rows are already PURGING. The practice sessions and their children go with it on cascade.

### Identity and cookie

- **Cookie.** `speakora_guest` holds the raw token (32 random bytes, base64url). It is HttpOnly, `SameSite=Lax`, `Secure` in production, `Path=/` and `Max-Age=86400`.
- **Who the request is.** `resolveSessionPrincipal` (`src/modules/practice/auth.ts`):
  - A signed-in user always wins. A leftover guest cookie is ignored, and guest results are never moved into the account (UC-09 3c).
  - Otherwise, the cookie's token hash is looked up in `guest_sessions`. If the session is ACTIVE and `expires_at > now()`, the principal is `{ kind: "guest", guestSessionId }`.
  - An expired, purging or unknown cookie gives no principal. Routes then answer 401 with "Phiên dùng thử đã hết hạn (24 giờ). Hãy bắt đầu lại hoặc tạo tài khoản."
- **Getting a guest session.** Only the two session-creating endpoints (IELTS and Quick Check) create one, when a guest has no valid cookie. They set the cookie on the response. Within 24 hours the same guest session owns every practice session the guest starts. The expiry is fixed, not sliding.
- **Authorization.** `authorizeSessionRecord` compares `guest_session_id` with the principal's. All callers already go through it: answers, status, result, retry, answer audio and TTS.
- **Bearer tokens are removed.** The client no longer stores `sessionToken` or sends `Authorization: Bearer`. Fetches are same-origin, so the cookie is sent automatically. The `sessionStorage` copy of the guest session (used to resume after a reload) keeps only the session id and its questions, not a token.

### Guest Quick Check page

- **Page.** A new public page `/quick-check`, outside the `(learn)` group and the middleware matcher. A signed-in user is redirected to `/onboarding` or `/dashboard`, where the existing Quick Check lives.
- **Steps on the page:**
  1. An intro, per UC-08 step 1: three questions, how recording works, and that the CEFR level is only an estimate.
  2. A topic choice among the General topics that have a Quick Check set (the prefixes in `src/modules/practice/quick-check-selection.ts`), with Daily routine selected by default.
  3. Then the existing `PracticeSession` with `principalKind="guest"`.
- **Topics for guests.** A small read of active General topics, filtered to Quick Check prefixes, done server-side in the page. `/api/topics` stays signed-in only.
- **Question selection.** `createGeneralPracticeSession` takes an owner, `{ userId } | { guestSessionId }`. Guests have no history, so "recently answered" is empty for them. `selectQuickCheckQuestions` is unchanged.
- **Result page.** The existing Quick Check result (estimated CEFR, feedback, recommendation). For a guest it adds:
  - "Kết quả này chỉ lưu trong 24 giờ trên trình duyệt này và không chuyển vào tài khoản."
  - Two actions: "Tạo tài khoản" (`/auth/sign-up`) and "Làm lại".
- **Entry points.** The sign-in page gets a "Dùng thử không cần tài khoản" block with two links: "Kiểm tra trình độ nói (3 câu)" (`/quick-check`) and "Thi thử IELTS Speaking" (`/demo/speech`).

### Worker

- Before the STT or assessment provider call, and again right before saving the transcript or the result, the processor reads the owner of the job's session.
- If the session is owned by a guest session that is not ACTIVE, or whose `expires_at` has passed, the job is dropped:
  - it is marked FAILED with the error code `GUEST_EXPIRED`;
  - it is not retried;
  - no AI call is made and no result is written.
- This goes through the injected DB interface in `src/worker/processors.ts`, so it can be unit-tested like the rest.

### Cleanup

- **When it runs.** The worker loop runs a cleanup pass at most every 10 minutes, next to `claim_processing_job`. There is no new process.
- **Each pass:**
  1. Marks guest sessions that are expired, ACTIVE or EXPIRED, as PURGING, at most 20 per pass.
  2. For each PURGING session, lists the `user_answers` storage paths of its practice sessions.
  3. Deletes those objects from the `speaking-answers` bucket.
  4. Only if Storage succeeds, calls `purge_guest_session`.
  5. On a Storage error, keeps the row PURGING and retries on the next pass, so no file is left without a row pointing to it.
- **Command.** `npm run guest:purge` runs the same pass once, for local checks and for the legacy rows.

### Legacy guest rows

- Rows created with `guest_token_hash`, before this change, cannot be resumed under the new cookie identity. `authorizeSessionRecord` refuses them.
- The cleanup pass also removes legacy guest rows older than 24 hours, audio first.
- A guest who is mid-test at deploy time has to start again. This is acceptable for a demo-only flow.

### Abuse limit (NFR-05)

A guest session may create at most 3 practice sessions in its 24 hours, counting Quick Check and IELTS together. The fourth gets 429 with "Bạn đã dùng hết lượt thử hôm nay. Tạo tài khoản để luyện tiếp."

This does not stop a guest who clears cookies, but it bounds the AI cost per browser. It is the only rate limit this plan adds.

## Out of scope

- `practice_sets` / admin-authored Quick Check sets (UC-05 and Bảng 55–56). Quick Check keeps choosing its three questions per topic.
- Moving guest results into an account after sign-up. The report forbids it.
- IP-based rate limiting.

## Report changes

- **Bảng 36 (`practice_sessions`):** add the legacy `guest_token_hash` (nullable, read-only, purged after 24 hours), or drop it from the description once legacy rows are gone.
- **Bảng 53 (`guest_sessions`):** already matches. Add that a guest session holds at most 3 practice sessions.
- **UC-08 and UC-09:**
  - entry point: the sign-in page link;
  - topic choice for the guest Quick Check;
  - the 429 alternate flow when the limit is reached.
- **§4.6.8 (UC-08 sequence diagram):** empty; draw it from this flow.
- **Bảng 62 (API):** add `/quick-check` (page). The existing practice endpoints now also accept the guest cookie.

## Steps

1. Migration, plus `src/modules/guest/` (cookie helpers, `resolveGuestSession`, `createGuestSession`).
   - Verify with a migration test: the owner check, the 24 h default, RLS, and the RPCs refusing an expired guest.
   - Verify with unit tests for the cookie attributes and for the principal: a user beats a guest; expired, purging and unknown cookies give none.
2. Session creation (IELTS and Quick Check) with the owner type, the guest cap and the cookie. Then `authorizeSessionRecord`, and the client without Bearer tokens.
   - Verify with route tests: guest Quick Check 201 with a cookie; the same guest reuses the session; the fourth session gets 429; an expired cookie gets 401; a guest cannot start a normal topic practice.
   - Also check that existing practice and TTS tests still pass.
3. The `/quick-check` page, the guest result notes and the sign-in links. Verify with component tests for the guest result notes, and a browser check at desktop width.
4. Worker expiry guard and the cleanup pass. Verify with processor tests (an expired guest job makes no AI call and writes no result) and cleanup tests (a Storage failure keeps the row; success purges it).
5. Docs:
   - `docs/architecture/practice-session-flow.md`: guest identity, expiry, cleanup;
   - `docs/architecture/database-and-storage.md`;
   - `docs/README.md`.

## Verification

- `npm run check`, `npm test` and `npm run build`.
- In `npm run dev`, in a private window:
  - from `/auth/sign-in`, open the Quick Check;
  - finish three answers and see the result;
  - reload mid-test and resume;
  - check in DevTools that the `speakora_guest` cookie is HttpOnly and that no token appears in `sessionStorage` or in request URLs;
  - start a fourth session and get 429;
  - in the database, set `expires_at` in the past: the next request gets 401, and `npm run guest:purge` removes the rows and the audio files.
- Sign in in the same window and check that the guest results are not in `/history`.

# Daily plan ("Hôm nay học gì?" by minutes)

Status: merged into [2026-11-21-learning-path-report-flows.md](2026-11-21-learning-path-report-flows.md) and implemented there. A review item is done when `roadmap_review_completions` has its row, so the separate acknowledge route below was not built.

## Context

The graduation report describes a daily plan that the app does not have:

- §3.4.1 and Bảng 4: "Hôm nay học gì?" picks activities from the steps and review suggestions to fit the learner's daily time. A step can take several sessions; skipping a day neither completes nor skips a step.
- §3.4.2: at most one review suggestion with a source first, then the activity being learned, then new content. At most 4 activities, for a budget of 5, 10, 15, 20 or 30 minutes. Minutes are estimates, and a speaking activity is never split. When nothing fits, the learner may go over the estimate or leave it for another session.
- §3.4.3: changing the daily minutes adjusts the rest of today's plan without rebuilding the steps.
- UC-13 step 5 and alternate flows 5a and 5b; Bảng 61 `roadmap_daily_plans` (stored plan, `local_date`, `timezone_snapshot`, roadmap id and revision, `revision`, `items_snapshot` with at most 4 current activities and 1 review, cancelled items kept).
- Spec `docs/specs/learning-path-mvp-v1.1.md` §6.3 and §6.4 give the same rules in more detail:
  - one plan per user and local day;
  - the plan is created and reconciled by an idempotent POST, and GET stays read-only;
  - done items stay;
  - only items not yet done are recomputed;
  - the remaining budget is the daily minutes minus the estimated minutes of the items done today;
  - replaced items are kept as CANCELLED and do not count towards the 4.

What the code does today:

- A minute-budget plan (`today-plan.ts`, computed on every GET, nothing stored) existed and was **removed on 2026-11-08**. It mixed activities from several steps in one list, which confused learners (see `docs/plans/2026-11-05-learning-path.md`, "UX revision").
- Since then, "Hôm nay học gì?" (`src/components/learning-path/current-step-card.tsx`) lists the current step's three required activities with one "next" button and at most one review hint. Minutes are informational only.
- `minutesPerDay` is stored on `learner_roadmaps` and can be changed in `/learning-path/settings` (`update_roadmap_minutes` raises the roadmap revision).
- Review suggestions are derived without storage (`src/modules/learning-path/review.ts`).

This plan brings the stored, budgeted plan back, designed so the list does not feel mixed again.

## Design

### Choosing today's items (pure function `planToday` in `src/modules/learning-path/today-plan.ts`)

**Inputs:**

- the step DTOs (activity status, assessment status, estimated minutes);
- the current review suggestion;
- `minutesPerDay`;
- today's stored items, if any.

**Rules, in order:**

1. **Keep what was already decided.** Items already DONE and items CANCELLED stay as they are, with their order and minutes. The used budget is the sum of the estimated minutes of DONE items.
2. **Review, at most 1.** If the overview has a review suggestion and today's plan has no review item yet, it comes first.
3. **Continue the current step.** Add the current step's unfinished required activities, in step order. A speaking activity whose assessment is pending counts as unfinished but is skipped, because nothing can be done on it now.
4. **Then new content, from the next step only.** This happens only once every unfinished required activity of the current step is already in today's plan. Knowledge activities (VOCAB, GRAMMAR_TIP) come first, then SPEAKING, following spec §6.3 "1–2 knowledge + 1 speaking when it fits". Nothing is taken from steps further ahead.
5. **Budget.** An item is added only if its estimated minutes fit what is left. A speaking activity is never split. Active items (planned and done, not cancelled) are at most 4.
6. **Nothing fits.** If no unfinished item fits and nothing is done today, the plan has 0 items plus the shortest candidate. The card offers it as "Học vượt dự kiến (~7 phút)" (UC-13 5b). A learner who finished today's items may also continue with the next candidate the same way.

**Reconciling an existing plan.** Planned items that are no longer chosen become CANCELLED and keep their history; new choices are appended. This happens after a completion, a new review suggestion or a minutes change. If the result equals the stored items, nothing is written.

**An item is DONE when:**

- *Activity item:* the activity has a completion in `roadmap_activity_progress`, whenever it was recorded. An activity completed before today is never chosen in the first place.
- *Review item, VOCAB or GRAMMAR_TIP target:* the learner presses "Mình đã ôn xong" on the step page, which marks the review item only. The original completion is untouched, as spec §6.4 requires.
- *Review item, SPEAKING target:* a roadmap launch of that activity, created after the item, reaches a graded session. This is the same rule that clears the suggestion today.

**Why it should not feel mixed again.** The card still shows the current step first, and a next-step item appears only when the current step's remaining work is already planned and minutes are left. Items from another step carry a small "Bước 2" label. The road map and the step page are unchanged.

### Data (new migration `supabase/migrations/202611180001_roadmap_daily_plans.sql`)

`roadmap_daily_plans`, following Bảng 61. The table was called `path_id` there, but the code calls the roadmap table `learner_roadmaps`, so the column is `roadmap_id`.

| Column | Notes |
|---|---|
| `id uuid pk` | |
| `user_id` | References `auth.users`, on delete cascade |
| `local_date date` | The day in the learner's timezone |
| `timezone_snapshot text` | Kept when the profile timezone changes later |
| `roadmap_id` | References `learner_roadmaps`, on delete cascade |
| `roadmap_revision int` | The roadmap revision the plan was built from |
| `minutes_per_day int` | The budget the plan was built with |
| `revision int` | From 1; raised on each reconcile that changes the items |
| `items jsonb` | Array of items, see below |
| `created_at`, `updated_at` | |

- Constraints and access: `unique (user_id, local_date)`, RLS on, privileges revoked from anon and authenticated.
- **Item fields:**
  - `id` (uuid) and `kind` (ACTIVITY or REVIEW);
  - `stepId`, `activityId`, `activityVersion`, `activityType`;
  - `estimatedMinutes`, `reason` (REVIEW, CONTINUE or NEW), `order`;
  - `state` (PLANNED, DONE or CANCELLED) and `doneAt`;
  - for a review: `reviewTag` and `sourceSessionId`.
- **`save_roadmap_daily_plan(p_user_id, p_local_date, p_timezone, p_roadmap_id, p_roadmap_revision, p_minutes, p_expected_revision, p_items)`** inserts the day's plan, or updates it only when `revision = p_expected_revision`. A stale revision raises `CONFLICT_REVISION`. The server then re-reads and reconciles once more.
  - The function checks that the roadmap belongs to the user and is ACTIVE.
  - It checks item counts: at most 4 active items and at most 1 review.

### Server flow

- **Where reconciling happens.** `POST /api/learning-path/sync`, which `ProgressSync` already calls when the learning-path page or a step page opens, now also reconciles today's plan after recording speaking completions. It returns `updated > 0` when either changed, so the page refreshes. This is the "idempotent mutation" of spec §6.4; page GETs stay read-only.
- **The day.** The local date comes from the server clock and `profiles.timezone` (`learnerLocalDate` in `src/modules/progress/rules.ts`), never from the client.
- **The home page.** It does not render `ProgressSync`. It reads today's stored plan if one exists. If there is none (the learner has not opened the roadmap today), it shows the plan `planToday` would build, computed in memory and not saved, so the home GET stays read-only. The plan is saved the next time the learner opens the roadmap.
- **Minutes change.** `update_roadmap_minutes` stays as it is. The next sync sees the new `minutesPerDay` and recomputes only the planned items (UC-13 5a, §3.4.3).
- **"Mình đã ôn xong".** New route `POST /api/learning-path/today/items/[itemId]/acknowledge`. It accepts a REVIEW item of today's plan whose target is VOCAB or GRAMMAR_TIP, and marks it DONE. It is idempotent and only accepts an item of the learner's own ACTIVE roadmap.

### UI

`current-step-card.tsx` becomes the plan card. It is shared by `/learning-path` and the home page, as now.

- **Header:** "Hôm nay học gì?", then "Bước 1: Chào hỏi cơ bản", then "Quỹ 15 phút · còn khoảng 8 phút".
- **List:** today's items in order. Each shows its task name ("Ôn lại: Học bài ngữ pháp" for a review), a "Bước 2" tag when it is not the current step, minutes or "Xong", and links to the step page at that activity. Cancelled items are not shown.
- **One main button:** the first planned item not done.
- **When everything planned is done:** "Xong kế hoạch hôm nay", plus a secondary "Học thêm: …" for the next candidate.
- **When nothing fits the budget:** "Hôm nay chưa có việc vừa N phút", plus "Học vượt dự kiến: … (~7 phút)".
- **The step page:** shows "Mình đã ôn xong" for an open review item of a knowledge activity, next to the activity.
- **The settings page:** says that changing minutes changes today's remaining items only.

## Out of scope

- Spaced repetition and multi-week schedules (spec and report exclude them).
- Measuring real time spent; minutes stay estimates.
- Changing how review suggestions are derived. The plan only stores the one shown.

## Report changes

- **Bảng 61:** the column is `roadmap_id` (references `learner_roadmaps`), not `path_id` / `learning_paths`. Add `minutes_per_day`. Rename `items_snapshot` to `items` and list its item fields.
- **UC-13 step 5:** the plan is built or adjusted when the learner opens the roadmap, and the home page shows it read-only.
- **§3.4.2:** new content comes only from the next step, and only after the current step's remaining work is planned.
- **Bảng 62 (API):** reconciling goes through `POST /api/learning-path/sync`. Add `POST /api/learning-path/today/items/:id/acknowledge`.

## Steps

1. Pure logic: `today-plan.ts` (`planToday`, `reconcileToday`).
   - Verify with unit tests for each rule: review first and at most 1; current step before next step; next step only after the current step is planned; budget with no split speaking; at most 4 active items; done items kept and their minutes deducted; replaced items CANCELLED and not counted; a lower budget after a minutes change; 0 items plus the shortest candidate; same input gives the same output.
2. Migration and repository: `save_roadmap_daily_plan`, reconcile inside `syncCompletions`, read in `getLearningPathOverview`.
   - Verify with a migration test (unique day, revision check, counts, RLS) and repository tests with the fake client (insert, no write when unchanged, `CONFLICT_REVISION` retried once).
3. The review acknowledge route and the step page button. Verify with route and repository tests (own item only, knowledge targets only, idempotent).
4. UI: the plan card on `/learning-path` and the home page, and the settings note.
   - Verify with component tests (budget line, step tag, done state, over-budget offer).
   - Take a desktop screenshot through `/dev-preview`.
5. Docs: `docs/architecture/learning-path.md`, both spec copies (mark §6.3/§6.4 implemented), `en.ts`, and the plans index.
   - Update the e2e flow (`e2e/learning-path.e2e.ts`) for the new card.

## Verification

- `npm run check`, `npm test` and `npm run build`.
- On the dev server, with a learner who has an ACTIVE roadmap:
  - open `/learning-path`; a plan row for today appears with at most 4 items within the budget;
  - finish the vocabulary; after the refresh it shows "Xong", the remaining minutes drop and no new row is created for the day;
  - change the minutes to 5; only the planned items change and the cancelled ones stay in `items`;
  - with a GRAMMAR review suggestion, the review item comes first, and "Mình đã ôn xong" marks it done without touching the original completion;
  - the home page shows the same plan.

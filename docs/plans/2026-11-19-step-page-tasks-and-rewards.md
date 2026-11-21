# Step page: one task at a time, with XP rewards

Status: done, 2026-11-19. Unit, view, repository and migration tests pass. The SQL integration test (needs Docker) and the e2e flow still need a run.

## Why

Reviewing `/learning-path/steps/[stepId]` at desktop width showed these problems:

- **Contradictory states.** The badge said "Chưa bắt đầu" while the first task said "Làm tiếp".
- **Copy that didn't match behaviour.** The page said "Làm lần lượt", but nothing followed an order.
- **No ending.** Finishing all three tasks folded everything, with no way on to the next step.
- **Misleading waiting text.** While speaking was being assessed, the page suggested "học tiếp phần khác" even when nothing else was left.
- **Too much nesting.** Panel, accordion, lesson and tabs were stacked, so the page reached about 2200 px with everything open.
- **No reward.** Finishing a task gave no feedback.

## Decisions (agreed with the product owner)

- **Layout.** Tasks are shown one at a time, below a stepper of tabs.
- **No lock inside a step.** Any task can be opened, and the order is only suggested. This keeps spec LP-09 and the "thứ tự đề xuất" of §5.
- **Real XP, granted once:**
  - +10 for each finished required task (`ROADMAP_ACTIVITY`);
  - +30 more when the task finishes the step (`ROADMAP_STEP`);
  - no daily-goal or streak credit;
  - a roadmap speaking session still earns its usual practice XP.
- **Duolingo-strength celebration.** A full-screen overlay opens for every task and every step. It has an XP count-up, a level bar, a synthesized chime and confetti. The chime can be muted, and `prefers-reduced-motion` removes the motion.

## What changed

**Data.** Migration `supabase/migrations/202611190001_roadmap_rewards.sql`:
- New `xp_events` types and amounts, and a `roadmap_step_id` column.
- `award_roadmap_rewards`, an internal helper using the idempotency keys `ROADMAP_ACTIVITY:<user>:<activity>:<version>` and `ROADMAP_STEP:<user>:<step>`.
- `complete_roadmap_activity` writes the completion and its XP in one transaction. It replaces the direct upsert in `acknowledgeActivity`.
- `sync_roadmap_completions` returns jsonb `{ updated, rewards, total_xp, level }`. Its completion rules are unchanged.
- XP is granted only by the call that records a completion, so there is no backfill.

**Server.**
- `acknowledgeActivity` returns `{ status, reward }`, and `syncCompletions` returns `{ updated, rewards }`. The `RoadmapReward` type is in `types.ts`.
- `getLearningPathStep` adds `nextStep`.

**UI.**
- `step-detail.tsx` (server) renders the task bodies, plus a banner for a completed step.
- `step-tasks.tsx` (client):
  - stepper tabs with the shared `taskState` wording;
  - selection from `#<activityId>`;
  - a "Tiếp: …" footer on finished tasks;
  - `ProgressSync`, placed inside the celebration provider.
- `celebration.tsx` holds the overlay and its provider. The numbers come from `src/modules/learning-path/rewards.ts`.
- `activity-fold.tsx` is removed.

**Tests.**
- `rewards-migration.test.ts`, `rewards.test.ts`;
- repository and route tests for the reward shapes;
- view tests for the tabs, the completed banner, the speaking-last waiting text and the overlay;
- `sql.integration.test.ts` checks rewards on Postgres;
- the e2e flow dismisses the overlay.

## Follow-up: sidebar layout (same day)

The 64 px title, the stepper and the panel heading pushed the lesson to about 600 px from the top, so on a 1080p screen
little of it was visible. Three static mockups were compared (a local-only `/dev-preview/step-mockups`), and the sidebar
version was chosen with less text:

- `step-tasks.tsx` lays the page out: a sticky 260 px sidebar (the step `head`, progress bar, a vertical tab list,
  `extras`) beside the panel, with `notices` (archived note, step-done banner) above it. The lesson now starts about
  150 px from the top.
- Removed: the step objective, each tab's summary and minutes, the "gợi ý làm từ trái sang phải" note, the panel's
  heading and "Khoảng N phút", and the "Luyện thêm" explanation (now a "Không bắt buộc" label). A tab keeps one line only
  for a pending or failed assessment.
- Below 860 px the sidebar uses `display: contents`, so the page is head, a row of pills, the panel, then the extras.
- The step-done banner puts its buttons on a second row to fit the narrower column.

## Report changes (not made)

- The XP table in the thesis should list `ROADMAP_ACTIVITY` (+10) and `ROADMAP_STEP` (+30).
- Bảng 62 should note that `/acknowledge` and `/sync` return the reward.

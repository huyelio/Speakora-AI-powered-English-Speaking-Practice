# Learning Path (Lộ trình học)

The learning path is a coordination layer. It orders existing lessons into numbered steps, tracks what the learner has done, and suggests today's work. It does not grade, teach or store learning content of its own beyond short authored previews. Intent and acceptance criteria: [learning-path-mvp-v1.1.md](../specs/learning-path-mvp-v1.1.md). The MVP simplifications are recorded in [the plan](../plans/2026-11-05-learning-path.md).

## Pieces

| Piece | Where |
|---|---|
| Catalog of steps (units) and activities, versioned | `src/modules/learning-path/catalog/` (`catalogVersion`, `a1-daily-communication.ts`, `validate.ts`) |
| Pure rules: selection, status, reviews | `select-units.ts`, `step-status.ts`, `review.ts`, `overview.ts` |
| Database access (service role, owner-filtered) | `repository.ts` |
| HTTP | `src/app/api/learning-path/*` through `http.ts` (`roadmapRequest`, `{ error, code }`) |
| Pages | `src/app/(learn)/learning-path/` (overview or setup, `steps/[stepId]`, `settings`) |
| UI | `src/components/learning-path/` (`current-step-card.tsx` is the "Hôm nay học gì?" card, also used by `src/components/dashboard/roadmap-today-card.tsx`) |
| Schema | `supabase/migrations/202611050001_learning_path.sql`, rewards in `202611190001_roadmap_rewards.sql` |
| Tools | `npm run learning-path:check`, `npm run learning-path:seed-demo`, `npm run test:e2e` |

## Catalog

Units live in the repo as typed constants, like the conversation scenarios. Each unit has exactly one required VOCAB, GRAMMAR_TIP and SPEAKING activity, plus optional PRONUNCIATION and ROLEPLAY. SPEAKING names a GENERAL topic slug and reviewed `questions.code` values; the server resolves them to IDs at launch. GRAMMAR_TIP names a lesson of the [grammar library](grammar.md) by its never-changing slug (`source: { kind: "GRAMMAR_ITEM", slug }`). Changing what must be learned (words, lesson, question set) raises the activity `version`; the move from hard-coded patterns to library lessons raised every GRAMMAR_TIP to v2 (catalog `2026-11-15.1`). Later admin edits to a lesson do not. A completion only counts for the same id and version. `catalogVersion` is saved on each roadmap.

The written branch is "Giao tiếp hằng ngày", A1, six units (also offered for SOCIAL). `GENERAL_SOCIAL_SITUATIONS_B_006..008` were added to `raw_data/General English Topics.csv` for it. The authored vocabulary, the grammar lessons (`a1-greetings` … `a1-free-time` in `scripts/grammar/seed.json`) and the A1 fit of each question still need the team's content review.

**Generated steps (2026-11-21).** The report promises steps that depend on the learner's needs, level and what they already know (§1.4, §2.4). The product owner chose generated content without a manual review ([plan](../plans/2026-11-21-learning-path-report-flows.md)).

- **Goals.** There are nine (`roadmapGoalCodes`), one per profile learning need except IELTS and TOEIC (`goals.ts`). Each lists its GENERAL topics in priority order (`goal-topics.ts`).
- **Generator.** On preview and confirm, `generateUnits` (`generate-units.ts`, pure) builds one step per topic of the goal: the learner's preferred topics first, then the goal's order. Topics a written step already covers are skipped.
- **What each generated step contains:**
  - three ACTIVE questions at the difficulty the level maps to (A1–A2 BEGINNER, B1–B2 INTERMEDIATE, C1–C2 ADVANCED). The upper level of a band takes the next three, so A1 and A2 differ.
  - 4–8 words: the level first, then one level below, then one above.
  - a PUBLISHED grammar lesson at or below the level. Ranking: the closest level first, then the topic, then one the learner has not learned. A lesson is used once per roadmap.
  - a pronunciation link.
- **Gaps.** A topic short of content is a gap.
- **Already known.** A step whose required work is all done is left out and counted as `skippedKnown`.
- **Ids.** Unit ids are `GEN_<LEVEL>_<TOPIC>`. Activity ids add a hash of their content ids, so changed content gets a new id and an old completion does not carry over.
- **Size.** A roadmap keeps at most 10 steps (`maximumRoadmapUnits`).
- **Unchanged.** Snapshots, launch and sync are as before, because they read `topicSlug` and `questionCodes` from the snapshot.
- **Content today.** It supports A1–B2. C1–C2 stay `NO_CONTENT` until ADVANCED questions exist. Lessons above A1 come from `npm run grammar:generate` (see [Grammar library](grammar.md)).

## Data

- `learner_roadmaps`: goal, content level, minutes per day, `revision`, `catalog_version`; `ACTIVE` or `ARCHIVED`. A partial unique index allows one ACTIVE roadmap per user. `unique(user_id, request_id)` makes confirm idempotent.
- `learner_roadmap_steps`: one row per assigned unit with a full **snapshot** of the unit. Pages render steps from the snapshot, never the live catalog. The GRAMMAR_TIP activity carries the PUBLISHED lesson it was confirmed with in `preview.lesson` (with the lesson `version`), built by `buildStepSnapshots` in `src/modules/learning-path/snapshot.ts`. Steps confirmed before 2026-11-15 keep `source: INLINE` with `preview.patterns`; the step page still renders them.
- `roadmap_launches`: one row per roadmap speaking session. `practice_session_id` is unique; `question_codes` is the assigned set.
- `roadmap_review_completions`: one review per suggestion (source session, target activity). Knowledge is `ACKNOWLEDGED`, speaking `SOURCE_SESSION`, pronunciation `PRONUNCIATION_SESSION` with `review_pronunciation_session_id` (unique, so one pronunciation session closes one review). Migration `202611290001_pronunciation_review.sql`.
- `roadmap_activity_progress`: DONE completions only. `unique(user_id, activity_id, activity_version)`. A partial unique index lets one source session complete at most one activity. A check allows `ACKNOWLEDGED` only for VOCAB and GRAMMAR_TIP, and requires a source session for SPEAKING.

All four tables have RLS on with no policies; only the service role reaches them, so every repository query filters by the signed-in user.

## Flows

**Setup and adjust.** `POST /preview` runs the selection and writes nothing. Selection keeps published units at exactly the chosen level, for the goal or CORE, whose speaking questions are ACTIVE in the bank and whose grammar lesson is PUBLISHED (`loadSourceAvailability`; a missing lesson is the gap `grammar source unavailable`). Confirm snapshots exactly the lessons that check read. It adds same-level prerequisites, drops units with a missing prerequisite or in a cycle (logged as content gaps), and sorts topologically with `orderIndex` then unit id as tie-breaks. Fewer than three units means `NO_CONTENT`. `POST /confirm` recomputes and calls `confirm_learner_roadmap`, which replays a known request id, requires `expectedRevision` to replace an ACTIVE roadmap, and archives it in the same transaction. `PATCH /settings` changes only the minutes and keeps the steps (`update_roadmap_minutes`). There are no preview tokens or draft rows.

**Knowledge.** `POST /activities/{id}/acknowledge` accepts VOCAB and GRAMMAR_TIP of the learner's ACTIVE roadmap only. It calls `complete_roadmap_activity`, which checks the owner and the ACTIVE roadmap again and writes the completion and its XP in one transaction (see Rewards). A replay records nothing.
- GRAMMAR_TIP shows the snapshotted lesson (`StepGrammar`, audio through `/api/tts?kind=grammar-step`, read from the snapshot) and is done when the learner presses "Mình đã học xong". The quick check and the speaking prompt are optional. The same press also writes `grammar_progress` for the lesson, so it shows ✓ in `/grammar`; learning a lesson in the library never completes a roadmap activity.
- VOCAB is done after the practice on the step page (`vocab-practice.tsx`, rules in `vocab-practice.ts`). There is one question per word: the Vietnamese meaning or the spoken word (browser speech synthesis), with four English options from the same step. Missed words come back at the end. The request carries `answers` (word → chosen word), and the server records the completion only when every snapshot word is answered correctly; otherwise it returns `VOCAB_PRACTICE_REQUIRED`. This stops a bare click, but it is not anti-cheat: the words are on the page. The source stays `ACKNOWLEDGED`.

**Speaking.** `POST /activities/{id}/launch` calls `create_roadmap_practice_session`:
1. It locks the roadmap row and replays a known request id.
2. It resumes the latest session of that activity still `IN_PROGRESS`, unless `repeat` is set.
3. It resolves the snapshot's topic and codes, then calls the unchanged `create_general_practice_session`.
4. It inserts the launch.

All of this happens in one transaction, so a failure leaves neither a session nor a launch. The learner then uses the normal `/practice/[sessionId]` player. That page shows "Quay lại lộ trình" only when the session has a launch.

**Sync.** The overview and step pages mount `ProgressSync`, which posts `/sync` with no body. `sync_roadmap_completions` records a SPEAKING completion for each launched session that meets all of these:
- it belongs to the user and is General practice, not a Quick Check;
- it is `COMPLETED`;
- it has a `GENERAL` assessment and a transcript for every question;
- its question codes match the launch's set.

The sync is idempotent. The worker is not changed. Free practice never completes an activity, even on the same topic. Since 2026-11-19 the RPC returns jsonb (`updated`, `rewards`, totals) instead of a count.

**Rewards.** Each completion recorded by `complete_roadmap_activity` or `sync_roadmap_completions` calls `award_roadmap_rewards`. It inserts into `xp_events`:
- `ROADMAP_ACTIVITY` (+10, key `ROADMAP_ACTIVITY:<user>:<activity>:<version>`) for the task;
- `ROADMAP_STEP` (+30, key `ROADMAP_STEP:<user>:<step>`) when every required tracked activity of that step's snapshot is now done.

Only the call that records a completion grants XP, so completions saved before the migration are not rewarded later, and a new roadmap that inherits done activities gives no step bonus. A roadmap speaking session still earns its usual practice XP on top. Roadmap XP counts on the leaderboard but not toward the daily goal or the streak. Both routes return the reward (XP granted, whether the step was completed, the total and level before and after) so the step page can celebrate it.

**Reads.** `getLearningPathOverview` is read-only. It loads the roadmap, steps, completions and `list_roadmap_launch_states`, then derives everything in `buildOverview`:
- **Step status.** COMPLETED means every required activity is done ("Hoàn thành bước học", never a level claim).
- **Current step.** The earliest step that is not completed. Steps are not locked, so work done ahead on a later step is saved and shows on that step's node, but it never moves the current step, the walked part of the road or the today card.
- **Reviews.** Weak skills come from the learner's weakness profile (see Weakness profile below), never from the model's `recommendation_tags`. A skill suggests a review when it is weak in the profile **and** the latest graded launched session of the step shows it. It maps through the unit's `reviewMap`; PRONUNCIATION falls back to the unit's PRONUNCIATION activity, so older snapshots work. A newer graded session without the weakness clears the suggestion, and so does a review recorded for it (see Review below).
- **Hôm nay học gì?** Since 2026-11-21 this is today's plan (`today-plan.ts`, report §3.4.2), built in memory from the overview and the plan stored for the learner's local day:
  - at most one review first, then the current step's open work, then the next step's work (knowledge first), but only once the current step's work is all planned;
  - an item joins only if its minutes fit what is left, speaking is never split, and at most four items are active;
  - done items stay, work finished today outside the plan uses today's minutes, and a planned item no longer chosen is CANCELLED but kept;
  - when nothing planned is left, the card offers "Học thêm" or, if nothing fit at all, "Học vượt dự kiến" with the shortest task.

**Review (report §3.6, 2026-11-21).** A review is recorded in `roadmap_review_completions`, one per suggestion (source session and target activity). It never touches the original completion and earns no XP.

- **Knowledge.** `POST /reviews` accepts only the suggestion the server derives now. VOCAB needs the practice passed again; GRAMMAR needs "Mình đã ôn xong". Recorded by `complete_roadmap_review`.
- **Before the activity is done.** Finishing the activity also records the review, so the learner does it once.
- **Speaking.** The launch takes `review: {sourceSessionId, tag}`, and `create_roadmap_practice_session` creates a new `purpose = 'REVIEW'` session (it resumes only an in-progress review of the same suggestion). `sync_roadmap_completions` records the review once that session is graded under the usual conditions.
- **Activity state.** REVIEW launches never stand for the activity's own state.
- **Pronunciation (2026-11-29).** The suggestion carries the source session's weak words (at most 5, the most recurring first). On the step page the "Luyện thêm" pronunciation link gets a review box. "Luyện các từ này" posts `/reviews/pronunciation` (`startPronunciationReview`), which matches the words to ACTIVE, IPA-ready vocabulary of the activity's topic at the step's band and opens a word pronunciation session through `create_pronunciation_session`. An open session made for the same words after the source session is resumed. Words not in the bank are only listed (`practiceAvailable: false`, error `NO_PRACTICE_ITEMS`). `/sync` records the review through `complete_roadmap_pronunciation_review` once a completed pronunciation session, created after the source session, holds every matched word. No XP. The today plan plans this review although the activity itself is never tracked.
- **Step page.** It shows the review box on the target task.

**Daily plan storage.** `roadmap_daily_plans` holds one row per user and local day (`learnerLocalDate`, profile timezone), with the roadmap, its revision, the minutes and the items.

- **Saving.** `POST /sync` reconciles and saves it through `save_roadmap_daily_plan`, which checks the ACTIVE roadmap, at most four active items and one review, and the expected revision. One retry on `CONFLICT_REVISION`.
- **Reading.** Page GETs only read.
- **Minutes change.** Changing the minutes re-plans only the unfinished items (UC-13 5a).

The overview page shows the settings line, then the steps as stops on a winding road (the walked part is olive, the current stop is ringed by its task progress) beside the "Hôm nay học gì?" card and the "Đã xong x/y bước" count. It plays short animations on load, and once for anything that became done since that browser last showed the roadmap (a `localStorage` snapshot per roadmap; display only, never a source of progress). `prefers-reduced-motion` turns them off. The step page (`step-detail.tsx`, `step-tasks.tsx`) shows the required tasks one at a time. A sticky 260 px sidebar holds the step's number, status and title (no objective), the "Đã xong x/y việc" bar, the tasks as a vertical list of tabs and the "Luyện thêm" links. Each tab shows only the task name and a dot (✓ done, ● started, ○ not started) joined by an olive road; a pending or failed assessment adds one line. The selected task's panel fills the right column, with no heading of its own. Below 860 px the sidebar dissolves into one column and the tabs become a row of pills. The order is a suggestion: any tab can be opened, and `#<activityId>` in the URL selects that task. A finished task offers "Tiếp: …" to the next unfinished one. A completed step shows a banner with "Sang Bước N" (`StepDto.nextStep`). Each completion opens a full-screen reward overlay (`celebration.tsx`): the XP counts up, the level bar fills, and there is a synthesized chime that can be muted (`localStorage`) and confetti. A finished step also gets the bonus and a link to the next step. `prefers-reduced-motion` drops the motion and keeps the numbers. Speaking rewards are celebrated when `ProgressSync` records them on the step page. The page previews the speaking prompts (read from the bank by code); pronunciation and role-play are the "Luyện thêm" links in the sidebar. The dashboard shows the same card: with an ACTIVE roadmap it replaces the next-lesson card; without one, the next-lesson card stays and a small "Tạo lộ trình" prompt is added.

## Weakness profile

`src/modules/recommendations/` (2026-11-29, [plan](../plans/2026-11-29-weakness-profile.md)). The roadmap reviews, the dashboard's topic suggestions and the General result's next topic all read it.

- **Adapters** (`weakness-sources.ts`, pure) turn stored results into observations. An observation says that one source assessed one skill, weak or not:
  - **A graded General session** (`observeAssessment`). A criterion is weak when its CEFR `level` is below the reference level (`LEVEL_GAP`), or when its example has a real correction (`CORRECTION`, not just case or punctuation). A correction is ignored when the level is above the reference level. `fluency_coherence` gives both FLUENCY and COHERENCE. Results from before per-criterion levels (2026-11-19) can only show corrections.
  - **The pronunciation of that session's answers** (`observeSpeakingPronunciation`). A word is weak by the result page's rule (`speakingWordNeedsPractice`: word or syllable below 70, missing or extra sound). The observation is weak with at least 2 different weak words.
  - **A word pronunciation session** (`observeWordPronunciation`). Each item's latest successful attempt is weak by `isWeakPronunciationResult`. The observation is weak with at least 2 weak items.
  - A source without usable data gives no observation, so missing data is never a weakness.
- **Profile** (`weakness.ts`, `weaknessProfile`). For each skill, the 5 newest observations. The skill is weak at 2 or more weak ones. Every conclusion keeps its sources and evidence.
- **Loader** (`weakness-repository.ts`, `loadLearnerWeakness`). Bounded queries, each filtered by the learner:
  - the 5 latest graded General sessions (not Quick Check), plus the roadmap sessions a review needs;
  - only the `pronunciation` branch of their transcripts' `provider_metadata`;
  - the 5 latest completed word pronunciation sessions.
- **Reference level.** Roadmap pages use the step's content level. The dashboard and the result page use `profiles.current_level`, or the lowest level of the learner's band.
- **Topic ranking.** It uses `topicWeaknessTags`, which leaves PRONUNCIATION out: it is about particular words, not about a topic.
- **The model's tags.** `recommendation_tags` stay in the assessment output and in `list_roadmap_launch_states`, but nothing reads them for weaknesses.

## Not tracked

PRONUNCIATION links to the vocabulary topic page and ROLEPLAY to `/conversation/session?scenario=…`. Neither has a launch, so neither ever counts toward progress. Roadmap sessions still earn the usual XP and streak credit, and count as "seen" for free-practice question selection.

## Verification

- `npx vitest run src/modules/learning-path src/app/api/learning-path src/components/learning-path` runs the unit, repository, migration, route and view tests.
- `V2_SQL_TEST=1 npx vitest run src/modules/learning-path/sql.integration.test.ts` runs the RPCs on a Docker Postgres with the real `create_general_practice_session`.
- `npm run learning-path:check` checks that every catalog reference resolves in the configured Supabase project.
- `npm run test:e2e` drives the demo flow in a browser. It needs `npm run dev`, the migration applied, and two seeded accounts (see `e2e/learning-path.e2e.ts`).

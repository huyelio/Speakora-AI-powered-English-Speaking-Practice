# Grammar Library

Status: implemented 2026-11-15 ([plan](../plans/2026-11-15-grammar-library.md)). Covers UC-07 (admin manages grammar content) and UC-12 (learner studies grammar) of the graduation report.

## Lesson shape

A lesson is short, about one screen at desktop width. Limits live in `grammarLimits` (`src/modules/grammar/types.ts`) and are enforced by the admin input reader; the table has backstop checks.

| Part | Required to publish | Limits |
|---|---|---|
| Title, CEFR level (A1–C2) | yes | title ≤ 80 |
| Explanation ("Dùng khi nào") | yes | ≤ 300 |
| Patterns, each with its examples | yes | 1–4 patterns (optional form label AFFIRMATIVE / NEGATIVE / QUESTION, pattern ≤ 80, Vietnamese meaning ≤ 120), 1–2 examples each (English ≤ 120, Vietnamese ≤ 160) |
| Common mistakes ("Dễ sai") | no | ≤ 3 wrong/right pairs, optional note |
| Quick check ("Kiểm tra nhanh") | no | ≤ 3 multiple-choice questions, 2–4 options, one answer, optional explanation |
| Speaking prompt ("Thử nói") | no | a question and a sample answer with optional meaning |

Each playable sentence (every example and the sample answer) has an `id` inside the JSON. The server assigns ids to new sentences and keeps the ids the form sends back.

The quick check is a self-check only: the answer key is in the page, the check runs in the browser, nothing is sent or stored, and it never affects "Đã học", the roadmap, XP or CEFR. This is how it stays inside the learning-path spec's "no graded grammar exercises" rule. The speaking prompt has no recording and no grading.

## Data

Migration `supabase/migrations/202611150001_grammar_library.sql`:

- `grammar_items`: `slug` (unique, lowercase kebab, never changes), optional General `topic_id`, `title`, `explanation`, JSON `patterns`, `common_mistakes`, `quiz`, `speaking_prompt`, `cefr_level`, `tags`, `status` (DRAFT, PUBLISHED, ARCHIVED), `version` (raised on every save; the optimistic-lock token).
- `grammar_progress`: one row per learner and lesson (`unique(user_id, grammar_item_id)`) with the lesson version and time. Written by the library button and by the roadmap's grammar activity.
- Both tables have RLS on with no policies. Writes go through the audited admin RPCs listed in [Admin area](admin.md#grammar).

## Learner pages

- `/grammar` lists PUBLISHED lessons as cards with a ✓ once learned. CEFR tabs appear when lessons exist at more than one level; without `?level=` the learner's profile level is shown if it has lessons.
- `/grammar/[slug]` shows one PUBLISHED lesson (`GrammarLesson`, `src/components/grammar/grammar-lesson.tsx`). Draft, hidden and unknown slugs are 404.
- "Mình đã học xong" calls `POST /api/grammar/items/[id]/learned`, which accepts a PUBLISHED lesson only and inserts with `ignoreDuplicates`, so a replay returns the first mark. It gives no XP or streak and does not touch the roadmap.
- Audio: `GET /api/tts?kind=grammar&session=<lessonId>&item=<sentenceId>` reads the sentence from the PUBLISHED lesson for a signed-in user. It is fixed bank text, so it goes through the shared `tts-cache`.

## Roadmap

Each A1 roadmap step's GRAMMAR_TIP points at a lesson by slug. The lesson is snapshotted into the step at confirm, and the step page renders it from the snapshot with `/api/tts?kind=grammar-step&session=<stepId>&item=<sentenceId>`. Admin edits therefore reach only roadmaps confirmed later. A unit whose lesson is not PUBLISHED is a content gap. See [Learning path](learning-path.md).

Generated roadmap steps (2026-11-21) take any PUBLISHED lesson at or below their level, preferring the step's topic. The library had only A1 lessons, so `npm run grammar:generate` fills the gaps above A1:

- **What it generates.** For each active GENERAL topic and level (default `--levels A2,B1,B2`; also `--topics`, `--limit`, `--dry-run`) without a lesson, it asks OpenAI for one lesson (`OPENAI_GRAMMAR_MODEL`, else the assessment model). The prompt, schema and slug rules are in `src/modules/grammar/generate.ts`.
- **Validation.** It checks the lesson with the admin form rules and retries once with the rejected fields.
- **Saving.** It saves the lesson PUBLISHED through `admin_save_grammar_item` with the CLI actor, tagged `ai-generated`. There is no manual review (product decision); admins can edit or hide these lessons.
- **Reruns.** Existing topic and level pairs are skipped.

The six roadmap lessons must be PUBLISHED before the roadmap can be created: `npm run grammar:seed -- --publish` loads `scripts/grammar/seed.json` (ten original lessons written for Speakora, six of them for the roadmap) through the same validation and RPC as the admin form. It never overwrites an existing slug. `npm run learning-path:check` reports any catalog lesson that is not PUBLISHED.

# IELTS test sets (bộ đề IELTS)


## Context

An IELTS session (2 Part 1 / 1 Part 2 / 2 Part 3) is built by `selectIeltsSessionQuestions` (`src/modules/questions/ielts-selection.ts`), which draws each part from the **whole bank**. Part 1 questions come from unrelated sets and topics, and Part 3 is tied to the cue card only by a weak ranking (group → topic → `IELTS_Tnn_` code prefix). The bank (`raw_data/IELTS Test.csv`) already holds 5 real sets, T01–T05, but nothing stores them as sets. Admin can only edit single questions.

Goal: sessions are drawn from a **test set**. A set = Part 1 clusters + one Part 2+3 cluster. Admin manages sets with an audited form, and a script generates more Part 2+3 clusters with OpenAI.

User decisions (fixed): 5 questions per session (2/1/2); questions are reusable across sets; real set table, not derived from codes; order (1)+(3) → (4) → (5); run tests and typecheck after each step.

## Schema design (my choice, recorded in the plan doc)

**A cluster is a `question_groups` row** (IELTS mode); questions link through the existing `questions.group_id` + `sequence_in_group`.
- `TOPIC_SET` = a Part 1 cluster: Part 1 questions on one small topic (T01 has `work-or-studies` 6, `learning-english` 5, `teachers` 4).
- `CUE_CARD_SET` = a Part 2+3 cluster: one cue card plus its Part 3 questions (T01: 2 sub-topics × 5).

Why: the CSV importer (`src/modules/questions/csv.ts`, `admin_import_questions`) already supports `group_code`, `group_title`, `group_type` and `sequence`, and its defaults are exactly `CUE_CARD_SET` and `TOPIC_SET`. Generated clusters therefore import through the existing admin import with no new import path. Sharing happens at the cluster level: one Part 1 cluster can be used by many sets. A question belongs to one cluster, which is enough.

New migration `supabase/migrations/202612020001_ielts_test_sets.sql`:
- `ielts_test_sets(id, code unique ^IELTS_[A-Z0-9_]+$, title, status DRAFT|PUBLISHED|ARCHIVED, version, created_by, updated_by, created_at, updated_at)`
- `ielts_test_set_groups(test_set_id → sets on delete cascade, group_id → question_groups on delete restrict, part 'PART_1'|'PART_2_3', sequence_no, primary key(test_set_id, group_id))`, plus partial unique indexes: each set has at most one `PART_2_3` group, and each `PART_2_3` group is in at most one set. Part 1 groups may be shared, up to 3 sets each (decision 7).
- `practice_sessions.test_set_id uuid null references ielts_test_sets on delete restrict`.
- RLS on, `revoke all … from anon, authenticated` (same pattern as `202611150001_grammar_library.sql`).
- `ielts_test_set_publishable(set_id)`: at least one PART_1 group with ≥ 2 non-archived Part 1 questions; exactly one PART_2_3 group with exactly 1 non-archived Part 2 and ≥ 2 non-archived Part 3.

**Seed T01–T05 in the same migration**, from questions whose code matches `^IELTS_T\d+_P[123]_\d+$`:
- Part 1 groups are `IELTS_Tnn_P1_<TOPIC_SLUG_UPPER>` (one per set × topic). The Part 2+3 group is `IELTS_Tnn_P23`. `sequence_in_group` = row_number by code.
- The migration only sets `group_id` where it is null, so it never steals a question from another group.
- Sets `IELTS_Tnn` get the title `Tnn · <cue-card topic name>`. They are PUBLISHED when publishable, otherwise DRAFT.
- `on conflict do nothing` everywhere, so a fresh DB without the data seeds nothing.
- **Update `raw_data/IELTS Test.csv`** with matching `group_code, group_title, group_type, sequence` columns. A re-import overwrites `group_id` (`admin_import_questions` update branch), so without these columns a re-import would detach the clusters.

## Step 1 + 3: selection by test set, and the seeded data

1. Migration above, plus a new `create_ielts_practice_session(p_token_hash, p_question_ids, p_user_id, p_guest_session_id, p_test_set_id)`. It drops the 4-arg version and keeps the ownership and guest-slot checks from `202611160001_guest_sessions.sql`. It also checks that:
   - the set is PUBLISHED,
   - q1 and q2 are Part 1 questions in the same PART_1 group of the set,
   - q3 is the Part 2 question of the set's PART_2_3 group,
   - q4 and q5 are Part 3 questions of that same group.

   It writes `test_set_id` and keeps the prompt snapshot exactly as now. Grants go to service_role only.
2. Replace `src/modules/questions/ielts-selection.ts` (+ test) with a pure `selectIeltsTestSetSession(sets, recentSetIds, random)`:
   - **Eligible sets**: count ACTIVE questions only; a set needs a Part 1 group with ≥ 2 Part 1 questions, one Part 2, and a pair of Part 3 questions (rule below).
   - **Set choice**: random among eligible sets the learner has not used recently. If every set is recent, take the one used least recently.
   - **Part 1**: one random eligible Part 1 group, then 2 random questions from it, kept in group order.
   - **Part 2**: the set's cue card.
   - **Part 3**: a random consecutive pair (by `sequence_in_group`) that shares a `topic_id`. If no such pair exists, fall back to any consecutive pair.
   - It throws `IeltsTestSetUnavailableError` when no set is eligible.
3. `createPracticeSession` (`src/modules/practice/repository.ts:112`):
   - Load PUBLISHED sets with a nested select: `ielts_test_sets → ielts_test_set_groups → question_groups → questions(id, code, status, sequence_in_group, topic_id, question_types(code))`.
   - For a user, load the `test_set_id`s of their last 10 IELTS sessions; a guest gets an empty list.
   - Call the RPC with `p_test_set_id`.
   - Map `IeltsTestSetUnavailableError` to a 503 in `src/app/api/practice/sessions/route.ts`, using a Vietnamese message with a `t()` key in `src/i18n/en.ts`.
4. Tests:
   - Rewrite the selection unit tests (cases: same-group Part 1, cue-card Part 3 pair, recent-set avoidance, ineligible sets, the error).
   - Update `src/modules/practice/repository.test.ts` fakes for the new query and RPC args.
   - Add `src/modules/questions/ielts-test-sets-migration.test.ts` (regex asserts: RPC checks, grants, seed guards `group_id is null`).
   - Add a CSV/migration naming-consistency test that reads `raw_data/IELTS Test.csv`.
   - Add a PGlite check script `scripts/verify-ielts-test-sets-migration.mjs`, modelled on `scripts/verify-admin-migrations.mjs`. It stubs the legacy tables, inserts T01 rows, applies the migration, asserts the clusters and set, and calls the RPC with valid and invalid picks.
5. Docs: update `docs/architecture/practice-session-flow.md`, `database-and-storage.md`, `question-bank.md` and `docs/specs/functional-requirements.md:37`. Add `docs/architecture/ielts-test-sets.md` and link it from `docs/README.md`.

Verify: `npx vitest run src/modules/questions src/modules/practice src/modules/guest`, `npm run check`, the PGlite script.

## Step 4: generate Part 2+3 clusters with OpenAI

- Pure module `src/modules/questions/ielts-generate.ts` holds:
  - the instructions and a strict JSON schema: cue card `Describe …` + 4 bullets (the last starts `explain`), cue topic slug, and 2 Part 3 sub-topics × 5 questions with slugs;
  - few-shot examples built from the 5 existing sets in the CSV;
  - validation;
  - deduplication: normalized-token Jaccard ≥ 0.6 against existing cue cards (CSV + DB) and earlier clusters in the run, and exact-normalized duplicates for Part 3;
  - a CSV writer in the current format. Group code `IELTS_Gnnn_P23` continues from the highest existing number, with `group_type=CUE_CARD_SET` and `sequence`. Fields: `status=REVIEW`, `source_name=AI_GENERATED`, `license=AI_GENERATED`, difficulty INTERMEDIATE (Part 2) and ADVANCED (Part 3), as in the existing data.
- CLI `scripts/ielts/generate-clusters.ts` with an npm script `ielts:generate`. Usage: `-- --count 10 [--topics a,b] [--dry-run]`. It follows `scripts/grammar/generate.ts`: Responses API with `json_schema` strict, the `option()` helper for PowerShell flags, and one retry with the rejection reason.
- Every output is re-validated with the existing `parseQuestionCsv`/record validation before writing.
- Output goes to `raw_data/ielts-generated/<date>-clusters.csv` plus `<date>-clusters.meta.json`. The meta file records: model, instructions, schema, example set codes, per-cluster input, rejected drafts and reasons, and a timestamp, for the thesis.
- Model: `OPENAI_IELTS_MODEL || OPENAI_ASSESSMENT_MODEL || "gpt-5.4-mini"`, the same fallback as grammar.
- Tests (no network): `ielts-generate.test.ts` covers schema validation, dedupe, CSV round-trip through `parseQuestionCsv`, and G-number continuation.
- Docs: a "AI-generated clusters" section in `docs/architecture/ielts-test-sets.md`. It covers the prompt, model, review flow (import → set form → publish activates) and provenance.

## Step 5: admin test-set management

- Migration `202612020002_admin_ielts_test_sets.sql`, using the grammar RPC pattern (`security definer`, `write_admin_audit` in the same transaction, `VERSION_CONFLICT`, service_role only):
  - **`admin_save_ielts_test_set(p_actor, p_set_id, p_expected_version, p_fields)`**:
    - `p_fields` = `{code, title, part1: [{group_id} | {new_group:{topic_id,title,questions:[text]}}], part23: {group_id} | {new_group:{topic_id,title,cue_card:{prompt,bullets[]},part3:[{text,topic_id}]}}}`.
    - New questions get codes `<SETCODE>_P1_nnn`, `_P2_nnn` and `_P3_nnn`, and groups `<SETCODE>_P1_<TOPIC>` and `<SETCODE>_P23`. New questions start with status REVIEW.
    - It writes the audits `IELTS_SET_CREATE` / `IELTS_SET_UPDATE`, plus `QUESTION_CREATE` with `{via:'ielts_set'}` for new questions.
    - A non-DRAFT set must stay publishable.
  - **`admin_set_ielts_test_set_status`**: DRAFT→PUBLISHED, PUBLISHED↔ARCHIVED, never back to DRAFT.
    - Publishing requires `ielts_test_set_publishable` and **activates the REVIEW/DRAFT questions of the set's groups**, which is the review step for AI clusters.
    - Activated codes go into the `IELTS_SET_STATUS` audit metadata.
  - **`admin_delete_ielts_test_set`**: only a DRAFT set with no sessions (`IN_USE` otherwise).
- Module `src/modules/admin/ielts-sets/{input,filters,repository}.ts` (+ tests), mirroring `src/modules/admin/grammar/`.
- API routes, all wrapped in `adminRequest` (covered by `routes-guard.test.ts`):
  - `src/app/api/admin/ielts-sets/route.ts` (GET list, POST create)
  - `[id]/route.ts` (GET, PATCH, DELETE)
  - `[id]/status/route.ts`
  - `clusters/route.ts` (IELTS groups with kind, topic, question counts and the sets that use them)
- Pages and components:
  - `src/app/admin/ielts-sets/{page,new/page,[id]/page}.tsx` with loading files.
  - Components `src/components/admin/ielts-set-{view,form,actions}.tsx`.
  - Nav entry "Bộ đề IELTS" in `admin-shell.tsx`; copy as `t()` keys in `en.ts`.
- **What the form does**:
  - Part 1 block: pick existing clusters (search; shows which sets use them), or "Thêm cụm mới" with a topic and question lines.
  - Part 2+3 block: pick an existing cue-card cluster (lists clusters not yet in any set first), or enter a new cue card with bullets and Part 3 lines.
  - The detail page lists every question with links to `/admin/questions/[id]`, so wording is edited there and shared clusters are not forked.
  - The detail page shows a publishability checklist.
- Tests: input validation, repository with fake client, migration regex tests (audit actions, publish rule, activation, grants). Extend the PGlite script to cover save, publish and delete.

Verify the whole feature: `npm test`, `npm run check`, `npm run build`.

## Decisions taken without asking (written into the plan doc)

1. Use `question_groups` as clusters instead of new cluster tables, so the existing CSV import supports clusters. Each question sits in one cluster (user confirmed 2026-12-02).
7. Sharing rule (user clarified 2026-12-02): only **Part 1 clusters** may be shared between sets, and sparingly.
   - A Part 2+3 cluster belongs to exactly one set. This is enforced by a unique index on `ielts_test_set_groups(group_id) where part = 'PART_2_3'`.
   - A Part 1 cluster may be used by **at most 3 sets**. The limit is checked in `admin_save_ielts_test_set` (`PART1_REUSE_LIMIT`) and also by the same constant in `input.ts`.
   - The form's Part 1 picker sorts clusters by fewest uses, shows "đang dùng ở N bộ", and disables clusters that are at the limit.
   - The Part 2+3 picker lists only clusters that no set uses yet.
   - The limit of 3 is my choice. It lets a new cue card borrow common Part 1 topics while most of a learner's sessions still feel different.
2. "Recent" means the learner's last 10 IELTS sessions. Guests get pure random.
3. Part 3 = a consecutive pair in the same sub-topic, because each set has 2 Part 3 sub-topics × 5 questions.
4. Generated and form-created questions start as REVIEW. Publishing a set activates them, so review happens on the set page.
5. The set form edits set composition and creates new clusters. Existing questions are edited in the existing question form.
6. The old `selectIeltsSessionQuestions` and its test are removed, because no other callers exist.

## Remaining after this work (to report)

- Apply the migrations to Supabase and re-import the updated CSV.
- Run `ielts:generate` with the real key and review the clusters in admin.
- Update the thesis `docs/bao-cao-tot-nghiep.tex`, which is not touched in this plan.

## Implementation notes (2026-12-02)

Status: steps 1–5 implemented. Changes from the plan above, with reasons:

- **Cue card bullets.** The generator asks for 5 bullets, the last starting with "explain". The plan said 4 + explain, but all five existing cue cards have 5 points.
- **No `clusters` API route.** The set pages load clusters and topics on the server, so a separate API would have no caller.
- **Unavailable-set message.** `IeltsTestSetUnavailableError` returns a plain Vietnamese message (with an `en.ts` entry), matching the other errors of `POST /api/practice/sessions`.
- **Part 3 in the form.** Part 3 is entered as 1–3 discussion topics with one question per line, not as one topic per question. This is closer to how sets are written, and it gives the selector its same-topic pairs.
- **Publishing activates questions.** Publishing activates both REVIEW and DRAFT questions of the set's clusters, and the audit metadata lists the activated codes.
- **Version on status change.** `admin_set_ielts_test_set_status` does not bump `version`, like the grammar status RPC.

Verified with `npm test`, `npm run check`, `npm run build`, the PGlite script `scripts/verify-ielts-test-sets-migration.mjs`, and one real `npm run ielts:generate -- --count 1 --dry-run`.

## Follow-up (2026-12-03)

- **Whole sets from the generator.** Generating only Part 2+3 clusters could not make many sets without sharing Part 1 clusters past the limit. `ielts:generate` now writes whole sets (2 new Part 1 clusters and 1 Part 2+3 cluster). The new `ielts:draft-sets` turns each imported set into a DRAFT test set.
- **REVIEW → DRAFT.** The first real import failed: the live `questions_status_check` does not accept REVIEW. That table predates the migrations, and the PGlite stub did not model the check. Generated rows and form-created questions now start DRAFT; migration `202612030001` replaces `admin_add_ielts_cluster_question`. The PGlite stub now keeps the live check.
- **Run on 2026-12-03.** Sets G006–G015 were generated, imported and drafted (10 sets, 210 questions). The first run of 10 kept 8: two sets were rejected twice as duplicates. A second run of 2 added the rest. They wait for admin review at `/admin/ielts-sets`. G011 (lost and found) is close in theme to G008 (lost item) and is worth a look before publishing.

# IELTS test sets

Status: implemented 2026-12-02 ([plan](../plans/2026-12-02-ielts-test-sets.md)).

An IELTS practice session has five questions in the order Part 1, Part 1, Part 2, Part 3, Part 3. All five come from one **test set** (bộ đề). Earlier sessions picked each part from the whole bank, so one session could mix questions from unrelated sets.

## Model

| Table | Role |
| --- | --- |
| `question_groups` (IELTS mode) | A **cluster**. `TOPIC_SET` holds the Part 1 questions of one small topic. `CUE_CARD_SET` holds one cue card and its Part 3 questions. Questions link through `questions.group_id` and are ordered by `sequence_in_group`. |
| `ielts_test_sets` | `code` (`IELTS_…`), `title`, `status` DRAFT \| PUBLISHED \| ARCHIVED, `version`. |
| `ielts_test_set_groups` | Links a set to its clusters: `part` PART_1 \| PART_2_3, `sequence_no`. |
| `practice_sessions.test_set_id` | The set a session was drawn from. Prompt snapshots are unchanged. |

Sharing rules:
- A set has one or more Part 1 clusters and exactly one Part 2+3 cluster.
- A Part 2+3 cluster belongs to one set only. Unique indexes enforce both rules.
- A Part 1 cluster may be shared by at most 3 sets. The limit is `PART1_REUSE_LIMIT` in `src/modules/admin/ielts-sets/input.ts`, and `admin_save_ielts_test_set` checks the same number.
- Each question is in one cluster, so questions are shared between sets only through Part 1 clusters.

Clusters reuse `question_groups` so that the question CSV import (`group_code`, `group_title`, `group_type`, `sequence`) creates them without a new import path. A CSV re-import overwrites `group_id`, so a CSV must always carry its cluster columns. `raw_data/IELTS Test.csv` does.

**Publish rule** (`ielts_test_set_publishable`, mirrored by `ieltsSetChecklist` for the admin page). A set is publishable when it has:
- a Part 1 cluster with at least two Part 1 questions;
- exactly one Part 2+3 cluster, with exactly one cue card and at least two Part 3 questions.

Archived questions do not count.

## Session selection

`selectIeltsTestSetSession` (`src/modules/questions/ielts-test-set-selection.ts`) receives every PUBLISHED set with its clusters, plus the set ids of the learner's last 10 IELTS sessions. Guests have no history. It works as follows:

1. It keeps only sets that can fill a session from ACTIVE questions.
2. It picks a random set the learner has not used recently. If every eligible set is recent, it takes the one used least recently.
3. **Part 1**: it picks a random eligible Part 1 cluster and takes 2 random questions from it, in cluster order.
4. **Part 2**: the set's cue card.
5. **Part 3**: a random consecutive pair in cluster order that shares a topic. Sets have two Part 3 sub-topics of five questions each. If no pair shares a topic, any consecutive pair is used.
6. If no set is eligible, it throws `IeltsTestSetUnavailableError`, which `POST /api/practice/sessions` returns as 503.

`create_ielts_practice_session(…, p_test_set_id)` checks:
- the set is PUBLISHED;
- the questions are active and in Part 1/1/2/3/3 order;
- q1 and q2 share one of the set's Part 1 clusters;
- q3–q5 are in the set's Part 2+3 cluster.

It then stores `test_set_id` with the session.

## Seeded sets

Migration `202612020001_ielts_test_sets.sql` turns the imported T01–T05 questions (codes `IELTS_Tnn_P{1,2,3}_nnn`) into clusters and sets:
- Part 1 clusters are `IELTS_Tnn_P1_<TOPIC>`, one per set and topic.
- The Part 2+3 cluster is `IELTS_Tnn_P23`.
- The sets are `IELTS_Tnn`, published when publishable.

The migration only fills `group_id` where it is null, and running the seed again changes nothing.

## Admin

`/admin/ielts-sets` lists sets by status and by text in code or title. The set page shows:
- the publish checklist;
- every question of its clusters, with links to `/admin/questions/[id]`, which is where wording is edited;
- the composition form.

The form builds a set from:
- **Part 1**: existing Part 1 clusters, sorted by how many sets use them. Clusters at the limit are disabled. The form can also create new clusters from a topic and one question per line.
- **Part 2+3**: an existing cluster that no set uses yet, or a new cue card. A new cue card has a prompt, "You should say" points, and Part 3 questions under 1–3 discussion topics.

| RPC | Behaviour |
| --- | --- |
| `admin_save_ielts_test_set(actor, set_id, expected_version, fields)` | Create or update. It replaces the cluster links and creates new clusters and questions. New questions get codes `<SET>_P1_nnn`, `_P2_nnn` and `_P3_nnn`, with status DRAFT (the live `questions_status_check` has no REVIEW; migration `202612030001_ielts_new_questions_draft.sql`). A set that is not a draft must stay publishable (`NOT_PUBLISHABLE`). Other errors: `VERSION_CONFLICT`, `DUPLICATE_CODE`, `INVALID_REFERENCE`, `CLUSTER_LIMIT`, `CLUSTER_IN_USE`. |
| `admin_set_ielts_test_set_status(actor, set_id, status)` | DRAFT→PUBLISHED, PUBLISHED↔ARCHIVED. Publishing requires the publish rule and turns the REVIEW/DRAFT questions of the set's clusters ACTIVE. The activated codes are recorded in the audit metadata. |
| `admin_delete_ielts_test_set(actor, set_id)` | Only a DRAFT that no session used (`IN_USE`). Clusters and questions stay in the bank. |

Audit actions: `IELTS_SET_CREATE`, `IELTS_SET_UPDATE`, `IELTS_SET_STATUS` and `IELTS_SET_DELETE` (entity `ielts_test_set`). Every new question is also logged as `QUESTION_CREATE` with `{ "via": "ielts_set" }`.

## AI-generated test sets

`npm run ielts:generate -- --count 10 [--topics "music,city parks"] [--dry-run]` (`scripts/ielts/generate-sets.ts`, pure logic in `src/modules/questions/ielts-generate.ts`) drafts whole test sets. Each set has two new Part 1 clusters (small everyday topics, 5 questions each, unrelated to the cue card as in the real test) and one Part 2+3 cluster. New Part 1 clusters keep sharing between sets rare.

- **Model.** `OPENAI_IELTS_MODEL`, else `OPENAI_ASSESSMENT_MODEL`, else `gpt-5.4-mini`. It is called through the Responses API with a strict JSON schema (`ieltsSetJsonSchema`).
- **Prompt.** The `ieltsGenerationInstructions` text, plus the five sets of `raw_data/IELTS Test.csv` as few-shot examples (two Part 1 topics each), the cue cards and Part 1 topics already used, and an optional cue card topic hint.
- **Checks.**
  - `validateIeltsSet`: Part 1 has 2 topics × 5 questions; the cue card starts with "Describe", has 5 points and the last starts with "explain"; Part 3 has 2 sub-topics × 5 questions; questions end with "?" and do not repeat.
  - Duplicate check against the CSV files, earlier output and (when `PROJECT_URL`/`SECRET_KEY` are set) the database. A cue card counts as a duplicate when its content-word Jaccard overlap is 0.6 or more. A Part 1 or Part 3 question counts as a duplicate when its normalized text is identical.
  - A rejected draft is retried once with the reason.
- **Output.**
  - `raw_data/ielts-generated/<time>-sets.csv` uses the question-bank format. Set `IELTS_Gnnn` continues the numbering, with clusters `IELTS_Gnnn_P1_<TOPIC>` (`TOPIC_SET`) and `IELTS_Gnnn_P23` (`CUE_CARD_SET`), `status=DRAFT`, `source_name=AI_GENERATED` and `license=AI_GENERATED`.
  - `<time>-sets.meta.json` records the model, instructions, schema, example set codes, per-set input and rejected drafts with reasons. These records are kept for the thesis.

Review flow:
1. Import the CSV: `npm run questions:import -- <csv>` or `/admin/questions/import`.
2. `npm run ielts:draft-sets -- <csv>` (`scripts/ielts/draft-sets.ts`) creates one DRAFT test set `IELTS_Gnnn` per generated set through `admin_save_ielts_test_set` (null actor, audited). Existing sets are skipped.
3. Read each draft on its set page and edit wording on the question pages if needed.
4. Publish, which activates the questions.

`raw_data/ielts-generated/2026-12-02T16-34-53-359Z-clusters.csv` (G001–G005) comes from the first version of the script, which made Part 2+3 clusters only. It was not imported.

Generated content is original AI output reviewed by an admin, not official IELTS material (see the provenance warning in [Question bank](question-bank.md)).

## Verification

- `npx vitest run src/modules/questions src/modules/practice src/modules/admin/ielts-sets` covers selection, the generator, migration text and the admin input and repository.
- `node scripts/verify-ielts-test-sets-migration.mjs <pglite dist/index.js>` applies the three migrations to an isolated PGlite database with stubbed legacy tables, keeping the live `questions_status_check` (no REVIEW). It checks the seed, its idempotence, session RPC acceptance and refusals, and the admin save/publish/delete paths.

// Optional isolated PostgreSQL verification of the admin migrations. PGlite is a temporary test tool,
// not an application dependency. Pass its installed dist/index.js as argv[2].
// The legacy question-bank tables are not in supabase/migrations, so they are stubbed here with the
// unique keys the CSV importer relies on (its upsert onConflict targets).
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const { PGlite } = await import(process.argv[2] ? pathToFileURL(process.argv[2]).href : "@electric-sql/pglite");
const db = new PGlite();
const admin = "11111111-1111-4111-8111-111111111111";
const learner = "22222222-2222-4222-8222-222222222222";

async function rpc(name, params) {
  const slots = params.map((_, index) => `$${index + 1}`).join(",");
  return (await db.query(`select public.${name}(${slots}) as value`, params)).rows[0].value;
}
async function rejects(promise, message) {
  await assert.rejects(promise, (error) => error.message.includes(message));
}
async function one(sql, params = []) {
  return (await db.query(sql, params)).rows[0];
}

try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key, email text, created_at timestamptz not null default now(), last_sign_in_at timestamptz);
    insert into auth.users values ('${admin}', 'admin@example.com'), ('${learner}', 'learner@example.com');
    create table public.practice_modes(id uuid primary key default gen_random_uuid(), code varchar unique not null, name varchar not null default '', is_active boolean not null default true);
    create table public.question_types(id uuid primary key default gen_random_uuid(), mode_id uuid not null references public.practice_modes(id), code varchar not null, is_active boolean not null default true, unique(mode_id, code));
    create table public.topics(id uuid primary key default gen_random_uuid(), mode_id uuid references public.practice_modes(id), name varchar not null, slug varchar not null, description text, difficulty_level text check (difficulty_level is null or difficulty_level in ('BEGINNER', 'INTERMEDIATE', 'ADVANCED')), is_active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(mode_id, slug));
    create table public.question_groups(id uuid primary key default gen_random_uuid(), mode_id uuid not null, topic_id uuid, code varchar unique not null, group_type varchar not null, title varchar not null, shared_context text, difficulty_level varchar not null, status varchar not null, metadata jsonb not null default '{}', created_at timestamptz not null default now(), updated_at timestamptz not null default now());
    create table public.questions(id uuid primary key default gen_random_uuid(), mode_id uuid not null, question_type_id uuid not null, group_id uuid, topic_id uuid, code varchar unique not null, sequence_in_group smallint, prompt_text text not null, instruction_text text, prep_seconds smallint, answer_seconds smallint, replay_limit smallint, difficulty_level varchar not null, status varchar not null, version integer not null, config jsonb not null default '{}', created_at timestamptz not null default now(), updated_at timestamptz not null default now());
    create table public.question_prompt_items(id uuid primary key default gen_random_uuid(), question_id uuid not null references public.questions(id), item_type varchar not null, content text not null, sequence_no smallint not null, is_required boolean not null);
    create table public.profiles(user_id uuid primary key, display_name text, level text, onboarding_completed_at timestamptz, created_at timestamptz not null default now());
    create table public.xp_events(id uuid primary key default gen_random_uuid(), user_id uuid not null, amount integer not null, created_at timestamptz not null default now());
    create table public.user_streaks(user_id uuid primary key, current_streak integer not null default 0, longest_streak integer not null default 0);
    create table public.practice_sessions(id uuid primary key default gen_random_uuid(), user_id uuid, topic_id uuid, mode varchar not null default 'IELTS', status varchar not null default 'IN_PROGRESS', created_at timestamptz not null default now(), updated_at timestamptz not null default now());
    create table public.user_answers(id uuid primary key default gen_random_uuid(), status varchar not null default 'UPLOADED', error_message text, updated_at timestamptz not null default now());
    create table public.pronunciation_sessions(id uuid primary key default gen_random_uuid(), user_id uuid not null, topic_id uuid, status text not null default 'IN_PROGRESS', created_at timestamptz not null default now());
    create table public.vocabulary_sessions(id uuid primary key default gen_random_uuid(), user_id uuid not null, topic_id uuid, status text not null default 'IN_PROGRESS', created_at timestamptz not null default now());
    create table public.vocabulary_items(id uuid primary key default gen_random_uuid(), topic_id uuid not null references public.topics(id), word text not null check (char_length(trim(word)) > 0), meaning_vi text not null, definition_en text, example_sentence text not null, pronunciation_ipa text, level text not null check (level in ('BEGINNER', 'INTERMEDIATE', 'ADVANCED')), cefr_level text, status text not null default 'ACTIVE' check (status in ('DRAFT', 'ACTIVE', 'ARCHIVED')), source text, source_ref text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (source, source_ref),
      check (cefr_level is null or (level = 'BEGINNER' and cefr_level in ('A1', 'A2')) or (level = 'INTERMEDIATE' and cefr_level in ('B1', 'B2')) or (level = 'ADVANCED' and cefr_level in ('C1', 'C2'))));
    create table public.vocabulary_session_items(id uuid primary key default gen_random_uuid(), session_id uuid not null references public.vocabulary_sessions(id), vocabulary_item_id uuid not null references public.vocabulary_items(id));
    create table public.conversation_sessions(id uuid primary key default gen_random_uuid(), user_id uuid not null, status text not null default 'IN_PROGRESS', created_at timestamptz not null default now());
    create table public.processing_jobs(id uuid primary key default gen_random_uuid(), session_id uuid references public.practice_sessions(id), answer_id uuid, job_type varchar not null default 'STT', status varchar not null, attempt_count integer not null default 0, max_attempts integer not null default 3, next_retry_at timestamptz, locked_at timestamptz, locked_by text, error_message text, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
    insert into public.practice_modes(code) values ('IELTS'), ('GENERAL');
    insert into public.question_types(mode_id, code) select id, 'IELTS_PART_1' from public.practice_modes where code = 'IELTS';
    insert into public.question_types(mode_id, code) select id, 'IELTS_PART_2_CUE_CARD' from public.practice_modes where code = 'IELTS';
    insert into public.question_types(mode_id, code) select id, 'GENERAL_OPEN_TOPIC' from public.practice_modes where code = 'GENERAL';
    insert into public.topics(mode_id, name, slug) select id, 'Work', 'work' from public.practice_modes where code = 'IELTS';
    insert into public.topics(mode_id, name, slug) select id, 'Hidden', 'hidden' from public.practice_modes where code = 'IELTS';
    update public.topics set is_active = false where slug = 'hidden';
  `);

  for (const file of [
    "202611040001_admin_roles_audit.sql",
    "202611040002_admin_question_rpcs.sql",
    "202611040003_admin_import_questions.sql",
    "202611040004_admin_dashboard_stats.sql",
    "202608210004_retry_failed_jobs_atomic.sql",
    "202611040005_admin_jobs.sql",
    "202610280002_weekly_leaderboard.sql",
    "202611040006_admin_topics.sql",
    "202611040007_admin_vocabulary.sql",
    "202611040008_admin_learners.sql",
  ]) {
    await db.exec(await readFile(new URL(`../supabase/migrations/${file}`, import.meta.url), "utf8"));
  }

  // Roles and the append-only log.
  await db.query("insert into public.user_roles(user_id, role) values ($1, 'ADMIN')", [admin]);
  await rejects(db.query("insert into public.user_roles(user_id, role) values ($1, 'OWNER')", [learner]), "check");
  await rpc("write_admin_audit", [admin, "ROLE_GRANT", "user", learner, null, { role: "ADMIN" }, {}]);
  await rejects(db.query("update public.admin_audit_logs set action = 'X_Y'"), "append-only");
  await rejects(db.query("delete from public.admin_audit_logs"), "append-only");

  // Create, edit with optimistic version, hide.
  const ielts = await one("select id from public.practice_modes where code = 'IELTS'");
  const part1 = await one("select id from public.question_types where code = 'IELTS_PART_1'");
  const cueCard = await one("select id from public.question_types where code = 'IELTS_PART_2_CUE_CARD'");
  const generalType = await one("select id from public.question_types where code = 'GENERAL_OPEN_TOPIC'");
  const work = await one("select id from public.topics where slug = 'work'");
  const fields = { mode_id: ielts.id, question_type_id: part1.id, topic_id: work.id, code: "IELTS_WORK_1", prompt_text: " Do you work? ", difficulty_level: "BEGINNER", status: "DRAFT" };
  const created = await rpc("admin_save_question", [admin, null, null, fields, []]);
  assert.equal(created.version, 1);
  assert.equal(created.prompt_text, "Do you work?");
  await rejects(rpc("admin_save_question", [admin, null, null, fields, []]), "DUPLICATE_CODE");
  await rejects(rpc("admin_save_question", [admin, null, null, { ...fields, code: "IELTS_WORK_2", question_type_id: generalType.id }, []]), "INVALID_REFERENCE");

  const edited = await rpc("admin_save_question", [admin, created.id, 1, { ...fields, question_type_id: cueCard.id, prompt_text: "Describe your job", instruction_text: "You should say:" }, [{ item_type: "BULLET", content: "what it is" }, { item_type: "BULLET", content: " " }, { item_type: "BULLET", content: "why" }]]);
  assert.equal(edited.version, 2);
  assert.equal(edited.code, "IELTS_WORK_1");
  assert.deepEqual(edited.prompt_items.map((item) => [item.content, item.sequence_no]), [["what it is", 1], ["why", 2]]);
  await rejects(rpc("admin_save_question", [admin, created.id, 1, fields, []]), "VERSION_CONFLICT");

  const hidden = await rpc("admin_set_question_status", [admin, created.id, "ARCHIVED"]);
  assert.equal(hidden.status, "ARCHIVED");
  assert.equal(hidden.version, 2);
  await rejects(rpc("admin_set_question_status", [admin, created.id, "GONE"]), "INVALID_INPUT");
  const update = await one("select before, after from public.admin_audit_logs where action = 'QUESTION_UPDATE'");
  assert.equal(update.before.prompt_text, "Do you work?");
  assert.equal(update.after.prompt_items.length, 2);

  // Import: new rows inserted, unticked existing rows skipped, ticked rows overwritten without
  // touching status; hidden topics stay hidden and keep their name.
  const row = (code, extra = {}) => ({ code, mode: "IELTS", type: "IELTS_PART_1", topic: "work", topic_name: "Renamed", prompt: `Prompt ${code}`, bullets: [], item_type: "PROMPT_POINT", difficulty: "INTERMEDIATE", status: "ACTIVE", instruction: null, context: null, group_code: null, group_title: null, group_type: "TOPIC_SET", sequence: null, prep_seconds: null, answer_seconds: null, replay_limit: null, source_name: "csv", source_url: null, license: "ORIGINAL", source_file: "upload.csv", source_row: 2, ...extra });
  const first = await rpc("admin_import_questions", [admin, [row("IELTS_NEW_1"), row("IELTS_HIDDEN_1", { topic: "hidden" }), row("IELTS_NEW_TOPIC_1", { topic: "brand-new", topic_name: "Brand new" })], [], { file: "upload.csv" }]);
  assert.deepEqual(first, { inserted: 3, updated: 0, skipped: 0, topics_created: 1 });
  const topics = (await db.query("select slug, name, is_active from public.topics order by slug")).rows;
  assert.deepEqual(topics.map((t) => [t.slug, t.name, t.is_active]), [["brand-new", "Brand new", true], ["hidden", "Hidden", false], ["work", "Work", true]]);

  const second = await rpc("admin_import_questions", [admin, [row("IELTS_WORK_1", { prompt: "Imported", bullets: ["a", "b"], item_type: "BULLET" }), row("IELTS_NEW_1", { prompt: "Not ticked" })], ["IELTS_WORK_1"], {}]);
  assert.deepEqual(second, { inserted: 0, updated: 1, skipped: 1, topics_created: 0 });
  const overwritten = await rpc("admin_question_state", [created.id]);
  assert.equal(overwritten.prompt_text, "Imported");
  assert.equal(overwritten.status, "ARCHIVED");
  assert.equal(overwritten.version, 3);
  assert.equal(overwritten.prompt_items.length, 2);
  assert.equal((await one("select prompt_text from public.questions where code = 'IELTS_NEW_1'")).prompt_text, "Prompt IELTS_NEW_1");

  // A bad reference aborts the whole batch.
  await rejects(rpc("admin_import_questions", [admin, [row("IELTS_OK_2"), row("IELTS_BAD_2", { type: "NOPE" })], [], {}]), "INVALID_REFERENCE");
  assert.equal((await one("select count(*)::int as n from public.questions where code = 'IELTS_OK_2'")).n, 0);
  const imports = await one("select count(*)::int as n from public.admin_audit_logs where action = 'QUESTION_IMPORT'");
  assert.equal(imports.n, 2);

  // Dashboard numbers.
  await db.exec(`
    insert into public.profiles(user_id, onboarding_completed_at) values ('${admin}', now()), ('${learner}', null);
    insert into public.practice_sessions(user_id) values ('${learner}'), (null);
    insert into public.practice_sessions(user_id, created_at) values ('${learner}', now() - interval '40 days');
    insert into public.conversation_sessions(user_id) values ('${admin}');
    insert into public.processing_jobs(status) values ('FAILED'), ('SUCCEEDED');
    insert into public.processing_jobs(status, updated_at) values ('FAILED', now() - interval '40 days');
  `);
  const stats = await rpc("admin_dashboard_stats", [7]);
  assert.equal(stats.days, 7);
  assert.equal(stats.learners_total, 1);
  assert.equal(stats.active_learners, 2);
  assert.equal(stats.failed_jobs_total, 2);
  assert.equal(stats.failed_jobs_window, 1);
  assert.deepEqual(stats.sessions_per_day.map((d) => [d.kind, d.sessions]), [["CONVERSATION", 1], ["PRACTICE", 2]]);
  assert.equal((await rpc("admin_dashboard_stats", [9999])).days, 365);

  // Jobs: listing joins the owner, filters, and retry is audited only when something restarted.
  const failedSession = (await one("insert into public.practice_sessions(user_id, status) values ($1, 'FAILED') returning id", [learner])).id;
  const guestSession = (await one("insert into public.practice_sessions(user_id, status) values (null, 'PROCESSING') returning id")).id;
  const answer = (await one("insert into public.user_answers(status) values ('FAILED') returning id")).id;
  await db.query("insert into public.processing_jobs(session_id, answer_id, job_type, status, attempt_count, error_message) values ($1, $2, 'STT', 'FAILED', 3, 'OpenAI STT timed out')", [failedSession, answer]);
  await db.query("insert into public.processing_jobs(session_id, job_type, status) values ($1, 'ASSESSMENT', 'QUEUED')", [guestSession]);

  const failedList = await rpc("admin_list_jobs", ["FAILED", null, null, null, null, 25, 0]);
  assert.equal(failedList.total, 1);
  assert.equal(failedList.items[0].owner_email, "learner@example.com");
  assert.equal(failedList.items[0].session_status, "FAILED");
  assert.equal((await rpc("admin_list_jobs", [null, "ASSESSMENT", null, null, null, 25, 0])).items[0].is_guest, true);
  assert.equal((await rpc("admin_list_jobs", [null, null, null, null, "timed out", 25, 0])).total, 1);
  assert.equal((await rpc("admin_list_jobs", [null, null, null, null, failedSession.slice(0, 8), 25, 0])).total, 1);
  const today = (await one("select (now() at time zone 'Asia/Ho_Chi_Minh')::date::text as d")).d;
  assert.equal((await rpc("admin_list_jobs", ["FAILED", null, today, today, null, 25, 0])).total, 1);

  assert.deepEqual(await rpc("admin_retry_session_jobs", [admin, guestSession]), { retried: 0 });
  assert.deepEqual(await rpc("admin_retry_session_jobs", [admin, failedSession]), { retried: 1 });
  assert.equal((await one("select status from public.practice_sessions where id = $1", [failedSession])).status, "PROCESSING");
  const retriedJob = await one("select status, attempt_count, error_message from public.processing_jobs where session_id = $1", [failedSession]);
  assert.deepEqual(retriedJob, { status: "QUEUED", attempt_count: 0, error_message: null });
  assert.equal((await one("select status from public.user_answers where id = $1", [answer])).status, "UPLOADED");
  const retryAudit = await one("select before, after from public.admin_audit_logs where action = 'JOBS_RETRY'");
  assert.equal(retryAudit.before.failed_jobs[0].error_message, "OpenAI STT timed out");
  assert.deepEqual(retryAudit.after, { retried: 1 });
  assert.equal((await one("select count(*)::int as n from public.admin_audit_logs where action = 'JOBS_RETRY'")).n, 1);
  await rejects(rpc("admin_retry_session_jobs", [admin, "99999999-9999-4999-8999-999999999999"]), "NOT_FOUND");

  // Topics: create hidden by default, slug rules, rename audit, visibility toggle.
  const general = await one("select id from public.practice_modes where code = 'GENERAL'");
  const travel = await rpc("admin_save_topic", [admin, null, { mode_id: general.id, slug: "travel", name: "Travel", difficulty_level: "beginner" }]);
  assert.equal(travel.is_active, false);
  assert.equal(travel.difficulty_level, "BEGINNER");
  await rejects(rpc("admin_save_topic", [admin, null, { mode_id: general.id, slug: "travel", name: "Again" }]), "DUPLICATE_SLUG");
  await rejects(rpc("admin_save_topic", [admin, null, { mode_id: general.id, slug: "Bad Slug", name: "Bad" }]), "INVALID_INPUT");
  const renamed = await rpc("admin_save_topic", [admin, travel.id, { name: "Travel & trips", slug: "ignored", mode_id: ielts.id }]);
  assert.equal(renamed.slug, "travel");
  assert.equal(renamed.mode_id, general.id);
  assert.equal(renamed.name, "Travel & trips");
  await rejects(rpc("admin_save_topic", [admin, "99999999-9999-4999-8999-999999999999", { name: "Nope" }]), "NOT_FOUND");
  assert.equal((await rpc("admin_set_topic_active", [admin, travel.id, true])).is_active, true);
  await rpc("admin_set_topic_active", [admin, travel.id, true]);
  assert.equal((await one("select count(*)::int as n from public.admin_audit_logs where action = 'TOPIC_VISIBILITY'")).n, 1);

  // Vocabulary: create, optimistic update, CEFR rules, hide, import overwrite/skip and usage.
  const word = await rpc("admin_save_vocabulary_item", [admin, null, null, { topic_id: travel.id, word: " passport ", meaning_vi: "hộ chiếu", example_sentence: "Show your passport.", level: "BEGINNER", cefr_level: "A2" }]);
  assert.equal(word.word, "passport");
  assert.equal(word.status, "DRAFT");
  assert.equal(word.source, "admin-ui");
  await rejects(rpc("admin_save_vocabulary_item", [admin, null, null, { topic_id: travel.id, word: "x", meaning_vi: "x", example_sentence: "x", level: "BEGINNER", cefr_level: "C1" }]), "INVALID_INPUT");
  await rejects(rpc("admin_save_vocabulary_item", [admin, null, null, { topic_id: work.id, word: "x", meaning_vi: "x", example_sentence: "x", level: "BEGINNER" }]), "INVALID_REFERENCE");
  const editedWord = await rpc("admin_save_vocabulary_item", [admin, word.id, word.updated_at, { topic_id: travel.id, word: "passport", meaning_vi: "hộ chiếu (giấy tờ)", example_sentence: "Show your passport.", level: "INTERMEDIATE", cefr_level: "B1" }]);
  assert.equal(editedWord.level, "INTERMEDIATE");
  await rejects(rpc("admin_save_vocabulary_item", [admin, word.id, word.updated_at, { topic_id: travel.id, word: "p", meaning_vi: "p", example_sentence: "p", level: "BEGINNER" }]), "VERSION_CONFLICT");
  assert.equal((await rpc("admin_set_vocabulary_status", [admin, word.id, "ARCHIVED"])).status, "ARCHIVED");

  const vocabRow = (ref, extra = {}) => ({ source: "csv", source_ref: ref, topic_id: travel.id, word: `word-${ref}`, meaning_vi: "nghĩa", definition_en: null, example_sentence: "Example.", pronunciation_ipa: null, level: "BEGINNER", cefr_level: null, status: null, line: 1, ...extra });
  assert.deepEqual(await rpc("admin_import_vocabulary", [admin, [vocabRow("1", { cefr_level: "A1" }), vocabRow("2")], [], {}]), { inserted: 2, updated: 0, skipped: 0 });
  await db.query("update public.vocabulary_items set status = 'ARCHIVED' where source_ref = '1'");
  assert.deepEqual(await rpc("admin_import_vocabulary", [admin, [vocabRow("1", { word: "changed", level: "INTERMEDIATE" }), vocabRow("2", { word: "skip-me" })], ["csv::1"], {}]), { inserted: 0, updated: 1, skipped: 1 });
  const overwrittenWord = await one("select word, status, level, cefr_level from public.vocabulary_items where source_ref = '1'");
  assert.deepEqual(overwrittenWord, { word: "changed", status: "ARCHIVED", level: "INTERMEDIATE", cefr_level: null });
  assert.equal((await one("select word from public.vocabulary_items where source_ref = '2'")).word, "word-2");
  await rejects(rpc("admin_import_vocabulary", [admin, [vocabRow("3"), vocabRow("4", { topic_id: work.id })], [], {}]), "INVALID_REFERENCE");
  assert.equal((await one("select count(*)::int as n from public.vocabulary_items where source_ref = '3'")).n, 0);
  const vocabSession = (await one("insert into public.vocabulary_sessions(user_id, topic_id) values ($1, $2) returning id", [learner, travel.id])).id;
  await db.query("insert into public.vocabulary_session_items(session_id, vocabulary_item_id) values ($1, $2)", [vocabSession, word.id]);
  assert.deepEqual(await rpc("admin_vocabulary_usage", [word.id]), { learners: 1, sessions: 1 });

  const topicsList = await rpc("admin_list_topics", []);
  const travelRow = topicsList.find((topic) => topic.slug === "travel");
  assert.equal(travelRow.mode_code, "GENERAL");
  assert.equal(travelRow.words_total, 3);
  assert.equal(travelRow.words_active, 1);
  assert.equal(travelRow.sessions, 1);

  // Learners: list/search, detail, lock rules, leaderboard filter.
  await db.query("update public.profiles set display_name = 'Lan' where user_id = $1", [learner]);
  await db.query("insert into public.profiles(user_id, display_name, onboarding_completed_at) values ($1, 'Lan', now()) on conflict (user_id) do update set display_name = 'Lan', onboarding_completed_at = now()", [learner]);
  await db.query("update public.profiles set display_name = 'Admin' where user_id = $1", [admin]);
  await db.query("insert into public.xp_events(user_id, amount) values ($1, 25), ($1, 10), ($2, 10)", [learner, admin]);
  const learners = await rpc("admin_list_learners", [null, null, 25, 0]);
  assert.equal(learners.total, 2);
  assert.equal((await rpc("admin_list_learners", ["lan", null, 25, 0])).items[0].xp, 35);
  assert.equal((await rpc("admin_list_learners", [null, "ADMIN", 25, 0])).items[0].email, "admin@example.com");
  const detail = await rpc("admin_get_learner", [learner]);
  assert.equal(detail.email, "learner@example.com");
  assert.equal(detail.sessions.VOCABULARY, 1);
  assert.equal(detail.recent[0].topic, "Travel & trips");
  await rejects(rpc("admin_get_learner", ["99999999-9999-4999-8999-999999999999"]), "NOT_FOUND");

  const board = async () => (await db.query("select display_name from public.get_weekly_leaderboard($1, 0)", [admin])).rows.map((row) => row.display_name);
  assert.deepEqual(await board(), ["Lan", "Admin"]);
  await rejects(rpc("admin_lock_user", [admin, admin, "testing self"]), "CANNOT_LOCK_SELF");
  await rejects(rpc("admin_lock_user", [learner, admin, "testing admin"]), "CANNOT_LOCK_ADMIN");
  await rejects(rpc("admin_lock_user", [admin, learner, "  "]), "INVALID_INPUT");
  assert.deepEqual(await rpc("admin_lock_user", [admin, learner, "Spam trong hội thoại"]), { locked: true });
  await rejects(rpc("admin_lock_user", [admin, learner, "again please"]), "ALREADY_LOCKED");
  assert.equal((await rpc("admin_list_learners", [null, "LOCKED", 25, 0])).items[0].lock_reason, "Spam trong hội thoại");
  assert.deepEqual(await board(), ["Admin"]);
  assert.deepEqual(await rpc("admin_unlock_user", [admin, learner]), { locked: false });
  await rejects(rpc("admin_unlock_user", [admin, learner]), "NOT_LOCKED");
  assert.deepEqual(await board(), ["Lan", "Admin"]);
  const unlockAudit = await one("select before from public.admin_audit_logs where action = 'USER_UNLOCK'");
  assert.equal(unlockAudit.before.reason, "Spam trong hội thoại");

  console.log("Admin migrations verified in PGlite.");
} finally {
  await db.close();
}

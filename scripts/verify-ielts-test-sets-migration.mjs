// Optional isolated PostgreSQL check of the IELTS test-set migrations. PGlite is a temporary test tool, not an
// application dependency. Pass its installed dist/index.js as argv[2]. The legacy question-bank and session tables are
// stubbed with only the columns the migrations touch; questions.status keeps the live check (no REVIEW).
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const { PGlite } = await import(process.argv[2] ? pathToFileURL(process.argv[2]).href : "@electric-sql/pglite");
const db = new PGlite();
const learner = "22222222-2222-4222-8222-222222222222";
const admin = "11111111-1111-4111-8111-111111111111";
const migration = (file) => readFile(new URL(`../supabase/migrations/${file}`, import.meta.url), "utf8");
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const rejects = (promise, message) => assert.rejects(promise, (error) => error.message.includes(message));
const createSession = (ids, setId) => db.query(
  "select * from public.create_ielts_practice_session(null, $1::uuid[], $2::uuid, null, $3::uuid)",
  [ids, learner, setId],
);

try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key, email text);
    insert into auth.users values ('${learner}', 'learner@example.com'), ('${admin}', 'admin@example.com');
    create table public.practice_modes(id uuid primary key default gen_random_uuid(), code varchar unique not null, is_active boolean not null default true);
    create table public.question_types(id uuid primary key default gen_random_uuid(), mode_id uuid not null, code varchar not null, default_prep_seconds smallint, default_answer_seconds smallint, unique(mode_id, code));
    create table public.topics(id uuid primary key default gen_random_uuid(), mode_id uuid, name varchar not null, slug varchar not null, unique(mode_id, slug));
    create table public.question_groups(id uuid primary key default gen_random_uuid(), mode_id uuid not null, topic_id uuid, code varchar unique not null, group_type varchar not null, title varchar not null, shared_context text, difficulty_level varchar not null, status varchar not null, metadata jsonb not null default '{}');
    create table public.questions(id uuid primary key default gen_random_uuid(), mode_id uuid not null, question_type_id uuid not null, group_id uuid references public.question_groups(id), topic_id uuid, code varchar unique not null, sequence_in_group smallint, prompt_text text not null, instruction_text text, prep_seconds smallint, answer_seconds smallint, replay_limit smallint, difficulty_level varchar not null default 'INTERMEDIATE', status varchar not null default 'ACTIVE' check (status in ('ACTIVE', 'DRAFT', 'ARCHIVED')), version integer not null default 1, config jsonb not null default '{}', updated_at timestamptz not null default now());
    create table public.question_prompt_items(id uuid primary key default gen_random_uuid(), question_id uuid not null, item_type varchar not null default 'BULLET', content text not null, sequence_no smallint not null, is_required boolean not null default true);
    create table public.practice_sessions(id uuid primary key default gen_random_uuid(), mode varchar not null, user_id uuid, guest_session_id uuid, question_count smallint not null, created_at timestamptz not null default now());
    create table public.session_questions(id uuid primary key default gen_random_uuid(), session_id uuid not null, question_id uuid not null, question_version integer not null, sequence_no smallint not null, prompt_snapshot jsonb not null);
    create function public.claim_guest_session_slot(uuid) returns void language sql as 'select null';
    create function public.create_ielts_practice_session(text, uuid[], uuid, uuid) returns void language sql as 'select null';

    insert into public.practice_modes(code) values ('IELTS');
    insert into public.question_types(mode_id, code) select id, c from public.practice_modes, unnest(array['IELTS_PART_1','IELTS_PART_2_CUE_CARD','IELTS_PART_3']) c;
    insert into public.topics(mode_id, name, slug) select id, n, s from public.practice_modes,
      (values ('Work or studies','work-or-studies'), ('Teachers','teachers'), ('Learning skills','learning-skills'), ('Practical skills','practical-skills'), ('Lonely','lonely')) v(n, s);
    -- T01: two Part 1 topics, a cue card and two Part 3 questions. T02 has no cue card. One T01 question already
    -- sits in another group and must stay there.
    insert into public.question_groups(mode_id, code, group_type, title, difficulty_level, status)
      select id, 'OTHER_GROUP', 'TOPIC_SET', 'Other', 'INTERMEDIATE', 'ACTIVE' from public.practice_modes;
    insert into public.questions(mode_id, question_type_id, topic_id, code, prompt_text)
      select m.id, qt.id, t.id, v.code, v.code
      from public.practice_modes m
      join (values
        ('IELTS_T01_P1_001','IELTS_PART_1','work-or-studies'), ('IELTS_T01_P1_002','IELTS_PART_1','work-or-studies'),
        ('IELTS_T01_P1_003','IELTS_PART_1','teachers'), ('IELTS_T01_P1_004','IELTS_PART_1','teachers'),
        ('IELTS_T01_P1_005','IELTS_PART_1','teachers'),
        ('IELTS_T01_P2_001','IELTS_PART_2_CUE_CARD','learning-skills'),
        ('IELTS_T01_P3_001','IELTS_PART_3','practical-skills'), ('IELTS_T01_P3_002','IELTS_PART_3','practical-skills'),
        ('IELTS_T02_P1_001','IELTS_PART_1','lonely'), ('IELTS_T02_P1_002','IELTS_PART_1','lonely')
      ) v(code, type, slug) on true
      join public.question_types qt on qt.code = v.type
      join public.topics t on t.slug = v.slug;
    update public.questions set group_id = (select id from public.question_groups where code = 'OTHER_GROUP') where code = 'IELTS_T01_P1_005';
  `);

  for (const file of ["202611040001_admin_roles_audit.sql", "202611040002_admin_question_rpcs.sql", "202612020001_ielts_test_sets.sql", "202612020002_admin_ielts_test_sets.sql", "202612030001_ielts_new_questions_draft.sql"]) {
    await db.exec(await migration(file));
  }

  // Seed: clusters per set and topic, sequence by code, the foreign question untouched, T01 published, no T02 set.
  const groups = (await db.query("select code, group_type, title from public.question_groups where code like 'IELTS_T%' order by code")).rows;
  assert.deepEqual(groups.map((g) => g.code), ["IELTS_T01_P1_TEACHERS", "IELTS_T01_P1_WORK_OR_STUDIES", "IELTS_T01_P23", "IELTS_T02_P1_LONELY"]);
  assert.equal(groups.find((g) => g.code === "IELTS_T01_P23").title, "IELTS_T01_P2_001");
  assert.equal((await one("select g.code from public.questions q join public.question_groups g on g.id = q.group_id where q.code = 'IELTS_T01_P1_005'")).code, "OTHER_GROUP");
  assert.equal((await one("select sequence_in_group from public.questions where code = 'IELTS_T01_P3_002'")).sequence_in_group, 3);
  const sets = (await db.query("select code, title, status from public.ielts_test_sets order by code")).rows;
  assert.deepEqual(sets, [{ code: "IELTS_T01", title: "T01 · Learning skills", status: "PUBLISHED" }]);
  const links = (await db.query("select g.code, l.part, l.sequence_no from public.ielts_test_set_groups l join public.question_groups g on g.id = l.group_id order by l.sequence_no")).rows;
  assert.deepEqual(links.map((l) => `${l.part}:${l.code}:${l.sequence_no}`), [
    "PART_1:IELTS_T01_P1_WORK_OR_STUDIES:1", "PART_1:IELTS_T01_P1_TEACHERS:2", "PART_2_3:IELTS_T01_P23:3",
  ]);

  // Re-running the seed changes nothing.
  const before = await one("select count(*)::int as n from public.ielts_test_set_groups");
  await db.exec((await migration("202612020001_ielts_test_sets.sql")).replace(/^[\s\S]*?(?=do \$\$)/, "").replace(/-- Sessions now come[\s\S]*$/, ""));
  assert.equal((await one("select count(*)::int as n from public.ielts_test_set_groups")).n, before.n);

  // A cue card cluster cannot join a second set.
  await db.query("insert into public.ielts_test_sets(code, title) values ('IELTS_X', 'X')");
  await rejects(db.query(`insert into public.ielts_test_set_groups(test_set_id, group_id, part, sequence_no)
    select s.id, g.id, 'PART_2_3', 1 from public.ielts_test_sets s, public.question_groups g where s.code = 'IELTS_X' and g.code = 'IELTS_T01_P23'`), "duplicate key");

  // Session creation.
  const id = async (code) => (await one("select id from public.questions where code = $1", [code])).id;
  const setId = (await one("select id from public.ielts_test_sets where code = 'IELTS_T01'")).id;
  const [w1, w2, t3, t4, cue, p31, p32] = await Promise.all(
    ["IELTS_T01_P1_001", "IELTS_T01_P1_002", "IELTS_T01_P1_003", "IELTS_T01_P1_004", "IELTS_T01_P2_001", "IELTS_T01_P3_001", "IELTS_T01_P3_002"].map(id),
  );
  const rows = (await createSession([w1, w2, cue, p31, p32], setId)).rows;
  assert.equal(rows.length, 5);
  assert.equal((await one("select test_set_id from public.practice_sessions where id = $1", [rows[0].session_id])).test_set_id, setId);
  await rejects(createSession([w1, t3, cue, p31, p32], setId), "must come from the test set");
  await rejects(createSession([t3, t4, cue, p31, p32], null), "IELTS_TEST_SET_UNAVAILABLE");
  const lonely = await id("IELTS_T02_P1_001");
  await rejects(createSession([lonely, await id("IELTS_T02_P1_002"), cue, p31, p32], setId), "must come from the test set");
  await db.query("update public.ielts_test_sets set status = 'ARCHIVED' where id = $1", [setId]);
  await rejects(createSession([t3, t4, cue, p31, p32], setId), "IELTS_TEST_SET_UNAVAILABLE");


  // Admin: create a set from one shared Part 1 cluster and a new Part 2+3 cluster, then publish it.
  const topic = async (slug) => (await one("select id from public.topics where slug = $1", [slug])).id;
  const save = (setId, version, fields) => one("select public.admin_save_ielts_test_set($1, $2, $3, $4) as value", [admin, setId, version, fields]).then((row) => row.value);
  const teachers = (await one("select id from public.question_groups where code = 'IELTS_T01_P1_TEACHERS'")).id;
  const newCueCard = { new: { topic_id: await topic("learning-skills"), cue_card: { prompt: "Describe a useful app.", bullets: ["what it is", "explain why"] },
    part3: [{ topic_id: await topic("practical-skills"), questions: ["Why do apps matter?", "Will apps replace shops?"] }] } };
  const created = await save(null, null, { code: "IELTS_T06", title: "T06", part1: [{ group_id: teachers }], part23: newCueCard });
  assert.equal(created.status, "DRAFT");
  assert.deepEqual(created.groups.map((g) => `${g.part}:${g.code}`), ["PART_1:IELTS_T01_P1_TEACHERS", "PART_2_3:IELTS_T06_P23"]);
  const t06 = (await db.query("select code, status, sequence_in_group from public.questions where code like 'IELTS_T06_%' order by code")).rows;
  assert.deepEqual(t06.map((q) => `${q.code}:${q.status}:${q.sequence_in_group}`), ["IELTS_T06_P2_001:DRAFT:1", "IELTS_T06_P3_001:DRAFT:2", "IELTS_T06_P3_002:DRAFT:3"]);
  assert.equal((await one("select count(*)::int as n from public.question_prompt_items i join public.questions q on q.id = i.question_id where q.code = 'IELTS_T06_P2_001'")).n, 2);
  await rejects(save(null, null, { code: "IELTS_T06", title: "Again", part1: [{ group_id: teachers }], part23: newCueCard }), "DUPLICATE_CODE");
  const t01Cue = (await one("select id from public.question_groups where code = 'IELTS_T01_P23'")).id;
  await rejects(save(null, null, { code: "IELTS_T07", title: "T07", part1: [{ group_id: teachers }], part23: { group_id: t01Cue } }), "CLUSTER_IN_USE");
  await rejects(save(created.id, 1, { title: "T06", part1: [{ group_id: t01Cue }], part23: { group_id: t01Cue } }), "INVALID_REFERENCE");
  await rejects(save(created.id, 9, { title: "T06", part1: [{ group_id: teachers }], part23: { group_id: created.groups[1].group_id } }), "VERSION_CONFLICT");

  const published = (await one("select public.admin_set_ielts_test_set_status($1, $2, 'PUBLISHED') as value", [admin, created.id])).value;
  assert.equal(published.status, "PUBLISHED");
  assert.equal((await one("select count(*)::int as n from public.questions where code like 'IELTS_T06_%' and status = 'ACTIVE'")).n, 3);
  const audit = (await db.query("select action from public.admin_audit_logs where entity_id = $1 order by created_at, action", [created.id])).rows.map((r) => r.action);
  assert.deepEqual(audit, ["IELTS_SET_CREATE", "IELTS_SET_STATUS"]);
  assert.equal((await one("select count(*)::int as n from public.admin_audit_logs where action = 'QUESTION_CREATE'")).n, 3);

  // A published set cannot lose its cue card's Part 3, and cannot be deleted.
  await db.query("update public.questions set status = 'ARCHIVED' where code = 'IELTS_T06_P3_002'");
  await rejects(save(created.id, 1, { title: "T06", part1: [{ group_id: teachers }], part23: { group_id: created.groups[1].group_id } }), "NOT_PUBLISHABLE");
  await rejects(db.query("select public.admin_delete_ielts_test_set($1, $2)", [admin, created.id]), "IN_USE");

  // Part 1 clusters are shared by at most three sets.
  const cueCluster = async (code) => ({ new: { topic_id: await topic("learning-skills"), cue_card: { prompt: `Describe ${code}.`, bullets: [] },
    part3: [{ topic_id: await topic("practical-skills"), questions: ["A?", "B?"] }] } });
  await save(null, null, { code: "IELTS_T08", title: "T08", part1: [{ group_id: teachers }], part23: await cueCluster("T08") });
  await rejects(save(null, null, { code: "IELTS_T09", title: "T09", part1: [{ group_id: teachers }], part23: await cueCluster("T09") }), "CLUSTER_LIMIT");
  const draft = await save(null, null, { code: "IELTS_T10", title: "T10", part1: [{ new: { topic_id: await topic("teachers"), questions: ["Q1?", "Q2?"] } }], part23: await cueCluster("T10") });
  assert.equal(draft.groups[0].code, "IELTS_T10_P1_TEACHERS");
  await db.query("select public.admin_delete_ielts_test_set($1, $2)", [admin, draft.id]);
  assert.equal((await one("select count(*)::int as n from public.ielts_test_sets where code = 'IELTS_T10'")).n, 0);

  console.log("IELTS test-set migration checks passed.");
} finally {
  await db.close();
}

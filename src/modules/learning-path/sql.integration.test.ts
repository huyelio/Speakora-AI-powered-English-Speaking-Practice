import { execFileSync, spawn, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { catalogUnits } from "./catalog";

// Opt-in isolated PostgreSQL tests: V2_SQL_TEST=1 npx vitest run src/modules/learning-path/sql.integration.test.ts
const enabled = process.env.V2_SQL_TEST === "1";
const name = `speakora-lp-test-${process.pid}`;
function sql(query: string) {
  const result = spawnSync("docker", ["exec", "-i", name, "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-At"], { input: query, encoding: "utf8" });
  if (result.status !== 0) throw new Error(result.stderr);
  return result.stdout.trim();
}
function concurrentSql(query: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn("docker", ["exec", "-i", name, "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-At"]);
    let output = "", error = "";
    child.stdout.on("data", (data) => { output += String(data); });
    child.stderr.on("data", (data) => { error += String(data); });
    child.on("error", reject);
    child.on("close", (code) => code === 0 ? resolve(output.trim()) : reject(new Error(error)));
    child.stdin.end(query);
  });
}

const user = "10000000-0000-4000-8000-000000000001";
const other = "10000000-0000-4000-8000-000000000002";
const fresh = "10000000-0000-4000-8000-000000000003";
const mode = "00000000-0000-4000-8000-000000000001";
const type = "00000000-0000-4000-8000-000000000002";
const topics = { "social-situations": "20000000-0000-4000-8000-000000000001", "family-and-friends": "20000000-0000-4000-8000-000000000002" };
let requestSeq = 0;
const request = () => `40000000-0000-4000-8000-${String(++requestSeq).padStart(12, "0")}`;
const quote = (value: string) => value.replace(/'/g, "''");
const stepsJson = (count = 3) => quote(JSON.stringify(catalogUnits.slice(0, count).map((unit, index) => ({
  unit_id: unit.id, unit_version: unit.version, order_index: index + 1, selection_reason: "GOAL_MATCH", snapshot: unit,
}))));
const confirm = (userId: string, requestId: string, hash = "h", expected: number | null = null, steps = stepsJson()) =>
  `select confirm_learner_roadmap('${userId}','${requestId}','${hash}','DAILY_COMMUNICATION','A1',15,'test','${steps}'::jsonb,${expected ?? "null"})`;
const roadmapOf = (userId: string) => sql(`select id from learner_roadmaps where user_id='${userId}' and status='ACTIVE'`);
const stepOf = (roadmapId: string, unitId: string) => sql(`select id from learner_roadmap_steps where roadmap_id='${roadmapId}' and unit_id='${unitId}'`);
const launch = (userId: string, roadmapId: string, stepId: string, activityId: string, requestId = request(), hash = "h", repeat = false) =>
  `select launch_id || ',' || session_id || ',' || replayed || ',' || resumed from create_roadmap_practice_session('${userId}','${roadmapId}','${stepId}','${activityId}','${requestId}','${hash}',${repeat})`;
/** Answers, transcripts and a General assessment, then COMPLETED: what the worker leaves behind. */
const finish = (sessionId: string, opts: { transcribeAll?: boolean; assess?: boolean } = {}) => sql(`
  insert into user_answers(session_question_id, status) select id, 'TRANSCRIBED' from session_questions where session_id='${sessionId}';
  insert into transcripts(answer_id) select ua.id from user_answers ua join session_questions sq on sq.id = ua.session_question_id
    where sq.session_id='${sessionId}' ${opts.transcribeAll === false ? "and sq.sequence_no > 1" : ""};
  ${opts.assess === false ? "" : `insert into session_assessments(session_id, assessment_mode, raw_output) values ('${sessionId}','GENERAL','{"recommendation_tags":["GRAMMAR"]}');`}
  update practice_sessions set status='COMPLETED', completed_at=now() where id='${sessionId}';`);
const progressCount = (userId: string) => sql(`select count(*) from roadmap_activity_progress where user_id='${userId}'`);

describe.skipIf(!enabled)("learning path PostgreSQL transactions", () => {
  beforeAll(async () => {
    execFileSync("docker", ["run", "--rm", "-d", "--name", name, "-e", "POSTGRES_HOST_AUTH_METHOD=trust", "postgres:16-alpine"]);
    for (let i = 0; i < 40; i++) {
      if (spawnSync("docker", ["exec", name, "pg_isready", "-h", "127.0.0.1", "-U", "postgres"]).status === 0) break;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    // Minimal stand-ins for the live question bank and practice tables (see docs/architecture/question-bank-schema-snapshot.md).
    sql(`create role anon; create role authenticated; create role service_role;
      create schema auth; create table auth.users(id uuid primary key);
      insert into auth.users values ('${user}'),('${other}'),('${fresh}');
      create table practice_modes(id uuid primary key, code text, is_active boolean);
      create table topics(id uuid primary key, mode_id uuid, name text, slug text, is_active boolean, difficulty_level text);
      create table question_types(id uuid primary key, code text, is_active boolean, default_prep_seconds int, default_answer_seconds int);
      create table questions(id uuid primary key default gen_random_uuid(), mode_id uuid, question_type_id uuid, topic_id uuid, code text unique,
        prompt_text text, instruction_text text, prep_seconds int, answer_seconds int, status text, version int default 1, difficulty_level text);
      create table question_prompt_items(question_id uuid, content text, sequence_no int);
      create table practice_sessions(id uuid primary key default gen_random_uuid(), user_id uuid, topic_id uuid, mode text, difficulty_level text,
        question_count int, session_kind text, status text not null default 'IN_PROGRESS', completed_at timestamptz);
      create table session_questions(id uuid primary key default gen_random_uuid(), session_id uuid references practice_sessions(id) on delete cascade,
        question_id uuid, question_version int, sequence_no smallint, prompt_snapshot jsonb);
      create table user_answers(id uuid primary key default gen_random_uuid(), session_question_id uuid unique, status text);
      create table transcripts(id uuid primary key default gen_random_uuid(), answer_id uuid unique);
      create table session_assessments(id uuid primary key default gen_random_uuid(), session_id uuid unique, assessment_mode text, raw_output jsonb);
      create table public.xp_events(id uuid primary key default gen_random_uuid(), user_id uuid not null, amount integer not null,
        event_type text not null constraint xp_events_event_type_check check (event_type in ('ANSWER','SESSION','DAILY_GOAL','FIRST_TOPIC','CONVERSATION')),
        idempotency_key text not null unique, check ((event_type = 'ANSWER' and amount = 10) or event_type <> 'ANSWER'));
      insert into practice_modes values ('${mode}','GENERAL',true);
      insert into question_types values ('${type}','GENERAL_OPEN_TOPIC',true,15,60);
      insert into topics values ('${topics["social-situations"]}','${mode}','Social Situations','social-situations',true,'INTERMEDIATE'),
        ('${topics["family-and-friends"]}','${mode}','Family & Friends','family-and-friends',true,'BEGINNER');`);
    for (const unit of catalogUnits.slice(0, 3)) {
      const speaking = unit.activities.find((activity) => activity.type === "SPEAKING")!;
      if (speaking.type !== "SPEAKING") continue;
      const topicId = topics[speaking.source.topicSlug as keyof typeof topics];
      for (const code of speaking.source.questionCodes) {
        sql(`insert into questions(mode_id, question_type_id, topic_id, code, prompt_text, status, difficulty_level)
          values ('${mode}','${type}','${topicId}','${code}','Prompt ${code}','ACTIVE','BEGINNER')`);
      }
    }
    const general = readFileSync("supabase/migrations/202610110001_onboarding_quick_check.sql", "utf8")
      .match(/create or replace function public\.create_general_practice_session[\s\S]*?\$\$;/)![0];
    sql(general);
    sql(readFileSync("supabase/migrations/202611050001_learning_path.sql", "utf8"));
    sql(readFileSync("supabase/migrations/202611190001_roadmap_rewards.sql", "utf8"));
    sql(readFileSync("supabase/migrations/202611210001_learning_path_report_flows.sql", "utf8"));
  }, 30000);
  afterAll(() => { if (enabled) spawnSync("docker", ["rm", "-f", name]); });

  it("confirms once per request id and rejects a reused id with another payload (TC-30)", () => {
    const requestId = request();
    const first = JSON.parse(sql(confirm(user, requestId)));
    expect(first).toMatchObject({ revision: 1, replayed: false });
    expect(JSON.parse(sql(confirm(user, requestId)))).toEqual({ ...first, replayed: true });
    expect(() => sql(confirm(user, requestId, "other"))).toThrow(/REQUEST_CONFLICT/);
    expect(sql(`select count(*) from learner_roadmap_steps where roadmap_id='${first.roadmap_id}'`)).toBe("3");
    expect(() => sql(confirm(other, request(), "h", null, stepsJson(2)))).toThrow(/NO_CONTENT/);
  });

  it("keeps one ACTIVE roadmap under concurrent confirms (TC-04)", async () => {
    const results = await Promise.allSettled([concurrentSql(confirm(fresh, request())), concurrentSql(confirm(fresh, request()))]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(String((results.find((result) => result.status === "rejected") as PromiseRejectedResult).reason)).toMatch(/CONFLICT_REVISION/);
    expect(sql(`select count(*) from learner_roadmaps where user_id='${fresh}'`)).toBe("1");

    const same = request();
    const replays = await Promise.all([concurrentSql(confirm(other, same)), concurrentSql(confirm(other, same))]);
    expect(JSON.parse(replays[0]).roadmap_id).toBe(JSON.parse(replays[1]).roadmap_id);
  });

  it("changes minutes in place with a revision check (TC-14, TC-16)", () => {
    const roadmapId = roadmapOf(other);
    expect(JSON.parse(sql(`select update_roadmap_minutes('${other}','${roadmapId}',10,1)`))).toEqual({ revision: 2 });
    expect(() => sql(`select update_roadmap_minutes('${other}','${roadmapId}',5,1)`)).toThrow(/CONFLICT_REVISION/);
    expect(() => sql(`select update_roadmap_minutes('${user}','${roadmapId}',5,2)`)).toThrow(/NOT_FOUND/);
    expect(sql(`select minutes_per_day from learner_roadmaps where id='${roadmapId}'`)).toBe("10");
  });

  it("creates the assigned session with the launch, replays and resumes it, and repeats on request", async () => {
    const roadmapId = roadmapOf(user);
    const stepId = stepOf(roadmapId, "UNIT_A1_GREETINGS");
    const requestId = request();
    const [launchId, sessionId, replayed, resumed] = sql(launch(user, roadmapId, stepId, "A1_GREETINGS_SPEAKING", requestId)).split(",");
    expect([replayed, resumed]).toEqual(["false", "false"]);
    expect(sql(`select string_agg(prompt_snapshot->>'code', ' ' order by sequence_no) from session_questions where session_id='${sessionId}'`))
      .toBe("GENERAL_SOCIAL_SITUATIONS_B_001 GENERAL_SOCIAL_SITUATIONS_B_003 GENERAL_SOCIAL_SITUATIONS_B_006");
    expect(sql(`select practice_session_id from roadmap_launches where id='${launchId}'`)).toBe(sessionId);

    expect(sql(launch(user, roadmapId, stepId, "A1_GREETINGS_SPEAKING", requestId))).toBe(`${launchId},${sessionId},true,false`);
    expect(() => sql(launch(user, roadmapId, stepId, "A1_GREETINGS_SPEAKING", requestId, "other"))).toThrow(/REQUEST_CONFLICT/);
    expect(sql(launch(user, roadmapId, stepId, "A1_GREETINGS_SPEAKING"))).toBe(`${launchId},${sessionId},false,true`);
    const concurrent = request();
    const both = await Promise.all([1, 2].map(() => concurrentSql(launch(user, roadmapId, stepId, "A1_GREETINGS_SPEAKING", concurrent, "h", true))));
    expect(both[0].split(",")[1]).toBe(both[1].split(",")[1]);
    expect(both[0].split(",")[1]).not.toBe(sessionId);
    expect(sql(`select count(*) from roadmap_launches where user_id='${user}'`)).toBe("2");
  });

  it("refuses knowledge activities, other owners and unavailable sources without leaving a session (TC-31, TC-35)", () => {
    const roadmapId = roadmapOf(user);
    const stepId = stepOf(roadmapId, "UNIT_A1_GREETINGS");
    const sessions = sql("select count(*) from practice_sessions");
    expect(() => sql(launch(user, roadmapId, stepId, "A1_GREETINGS_VOCAB"))).toThrow(/INVALID_ACTIVITY_TYPE/);
    expect(() => sql(launch(other, roadmapId, stepId, "A1_GREETINGS_SPEAKING"))).toThrow(/NOT_FOUND/);
    expect(() => sql(launch(user, roadmapId, stepId, "A1_INTRO_SPEAKING"))).toThrow(/NOT_FOUND/);

    sql("update questions set status='ARCHIVED' where code='GENERAL_FAMILY_FRIENDS_B_005'");
    const retry = request();
    const family = stepOf(roadmapId, "UNIT_A1_FAMILY");
    expect(() => sql(launch(user, roadmapId, family, "A1_FAMILY_SPEAKING", retry))).toThrow(/SOURCE_UNAVAILABLE/);
    expect(sql("select count(*) from practice_sessions")).toBe(sessions);
    sql("update questions set status='ACTIVE' where code='GENERAL_FAMILY_FRIENDS_B_005'");
    expect(sql(launch(user, roadmapId, family, "A1_FAMILY_SPEAKING", retry))).toMatch(/,false,false$/);
  });

  it("syncs only a completed, graded, fully transcribed launched session, once (TC-07..11, TC-21, TC-22)", () => {
    const roadmapId = roadmapOf(user);
    const [, sessionId] = sql(`select id, practice_session_id from roadmap_launches where roadmap_id='${roadmapId}' and activity_id='A1_GREETINGS_SPEAKING' order by created_at limit 1`).split("|");
    const sync = () => sql(`select sync_roadmap_completions('${user}') ->> 'updated'`);
    expect(sync()).toBe("0");

    finish(sessionId, { transcribeAll: false });
    expect(sync()).toBe("0");
    sql(`insert into transcripts(answer_id) select ua.id from user_answers ua join session_questions sq on sq.id = ua.session_question_id
      where sq.session_id='${sessionId}' and sq.sequence_no = 1`);
    expect(sync()).toBe("1");
    expect(sync()).toBe("0");
    expect(sql(`select activity_id || ',' || completion_source || ',' || source_session_id from roadmap_activity_progress where user_id='${user}'`))
      .toBe(`A1_GREETINGS_SPEAKING,SOURCE_SESSION,${sessionId}`);

    // A free session on the same topic, completed and graded, completes nothing (no launch).
    const free = sql(`select session_id from create_general_practice_session('${user}','${topics["social-situations"]}',
      (select array_agg(id order by code) from questions where topic_id='${topics["social-situations"]}' and code like '%B_00_' limit 3)) limit 1`);
    finish(free);
    expect(sync()).toBe("0");

    // A launch pointing at someone else's session never completes for this learner.
    const foreign = sql(`select session_id from create_general_practice_session('${other}','${topics["family-and-friends"]}',
      (select array_agg(id) from questions where topic_id='${topics["family-and-friends"]}')) limit 1`);
    finish(foreign);
    sql(`insert into roadmap_launches(user_id, roadmap_id, step_id, activity_id, activity_version, purpose, practice_session_id, question_codes, request_id, request_hash)
      values ('${user}','${roadmapId}','${stepOf(roadmapId, "UNIT_A1_FAMILY")}','A1_FAMILY_SPEAKING',1,'INITIAL','${foreign}',
      array['GENERAL_FAMILY_FRIENDS_B_001','GENERAL_FAMILY_FRIENDS_B_002','GENERAL_FAMILY_FRIENDS_B_005'],'${request()}','h')`);
    expect(sync()).toBe("0");
    expect(progressCount(user)).toBe("1");
  });

  it("rewards each completion once and the step when its last required task is done", () => {
    const stepId = stepOf(roadmapOf(user), "UNIT_A1_GREETINGS");
    const xp = () => sql(`select string_agg(event_type || ':' || amount, ',' order by created_at, event_type) from xp_events where user_id='${user}'`);
    // The speaking completion synced above already gave its task XP; the step was not complete yet.
    expect(xp()).toBe("ROADMAP_ACTIVITY:10");
    const complete = (activityId: string, userId = user) => JSON.parse(sql(`select complete_roadmap_activity('${userId}','${stepId}','${activityId}')`));

    expect(complete("A1_GREETINGS_VOCAB")).toMatchObject({ activity_xp: 10, step_xp: 0, step_completed: false, total_xp: 20, level: 1 });
    expect(complete("A1_GREETINGS_GRAMMAR")).toMatchObject({ activity_xp: 10, step_xp: 30, step_completed: true, total_xp: 60 });
    expect(complete("A1_GREETINGS_GRAMMAR")).toMatchObject({ activity_xp: 0, step_xp: 0, step_completed: false, total_xp: 60 });
    expect(sql(`select count(*) from xp_events where user_id='${user}' and event_type='ROADMAP_STEP' and roadmap_step_id='${stepId}'`)).toBe("1");

    expect(() => complete("A1_GREETINGS_VOCAB", other)).toThrow(/NOT_FOUND/);
    expect(() => complete("A1_GREETINGS_SPEAKING")).toThrow(/INVALID_ACTIVITY_TYPE/);
    expect(sql("select count(*) from xp_events")).toBe("4");
  });

  it("ignores a graded session without a General assessment or with a different question set", () => {
    const roadmapId = roadmapOf(user);
    const [, sessionId] = sql(`select id, practice_session_id from roadmap_launches where roadmap_id='${roadmapId}' and activity_id='A1_FAMILY_SPEAKING' and user_id='${user}' order by created_at limit 1`).split("|");
    finish(sessionId, { assess: false });
    expect(sql(`select sync_roadmap_completions('${user}') ->> 'updated'`)).toBe("0");
    sql(`insert into session_assessments(session_id, assessment_mode, raw_output) values ('${sessionId}','GENERAL','{}');
      update roadmap_launches set question_codes = array['X','Y','Z'] where practice_session_id='${sessionId}'`);
    expect(sql(`select sync_roadmap_completions('${user}') ->> 'updated'`)).toBe("0");
  });

  it("records each review once: knowledge acknowledged, speaking only from a new graded REVIEW session (report §3.6)", () => {
    const roadmapId = roadmapOf(user);
    const stepId = stepOf(roadmapId, "UNIT_A1_GREETINGS");
    const source = sql(`select practice_session_id from roadmap_launches where roadmap_id='${roadmapId}' and activity_id='A1_GREETINGS_SPEAKING' order by created_at limit 1`);
    const review = (userId: string, activityId: string, sourceId = source) =>
      `select complete_roadmap_review('${userId}','${stepId}','${activityId}','GRAMMAR','${sourceId}') ->> 'recorded'`;
    expect(sql(review(user, "A1_GREETINGS_GRAMMAR"))).toBe("true");
    expect(sql(review(user, "A1_GREETINGS_GRAMMAR"))).toBe("false");
    expect(() => sql(review(user, "A1_GREETINGS_SPEAKING"))).toThrow(/INVALID_ACTIVITY_TYPE/);
    expect(() => sql(review(user, "A1_GREETINGS_VOCAB", request()))).toThrow(/NOT_FOUND/);
    expect(() => sql(review(other, "A1_GREETINGS_VOCAB"))).toThrow(/NOT_FOUND/);

    const reviewLaunch = (requestId = request()) => `select session_id || ',' || resumed from create_roadmap_practice_session('${user}','${roadmapId}','${stepId}',
      'A1_GREETINGS_SPEAKING','${requestId}','h',false,'${source}','FLUENCY')`;
    const [reviewSession, resumed] = sql(reviewLaunch()).split(",");
    expect(resumed).toBe("false");
    expect(reviewSession).not.toBe(source);
    expect(sql(reviewLaunch()).split(",")).toEqual([reviewSession, "true"]);
    expect(sql(`select purpose || ',' || review_tag from roadmap_launches where practice_session_id='${reviewSession}'`)).toBe("REVIEW,FLUENCY");
    expect(() => sql(`select * from create_roadmap_practice_session('${user}','${roadmapId}','${stepId}','A1_GREETINGS_SPEAKING','${request()}','h',false,'${request()}','FLUENCY')`))
      .toThrow(/NOT_FOUND/);

    const sync = () => sql(`select sync_roadmap_completions('${user}') ->> 'updated'`);
    expect(sync()).toBe("0");
    finish(reviewSession);
    expect(sync()).toBe("1");
    expect(sync()).toBe("0");
    expect(sql(`select completion_source || ',' || review_session_id from roadmap_review_completions where user_id='${user}' and target_activity_id='A1_GREETINGS_SPEAKING'`))
      .toBe(`SOURCE_SESSION,${reviewSession}`);
  });

  it("saves one daily plan per learner and day at the expected revision, within the report's limits", () => {
    const roadmapId = roadmapOf(user);
    const item = (kind: string, state = "PLANNED") => ({ kind, state, activityId: "A1_GREETINGS_VOCAB" });
    const save = (items: unknown[], expected: number | null, userId = user) =>
      `select save_roadmap_daily_plan('${userId}','2026-11-21','Asia/Ho_Chi_Minh','${roadmapId}',1,15,${expected ?? "null"},'${quote(JSON.stringify(items))}'::jsonb) ->> 'revision'`;
    expect(sql(save([item("ACTIVITY")], null))).toBe("1");
    expect(() => sql(save([item("ACTIVITY")], null))).toThrow(/CONFLICT_REVISION/);
    expect(sql(save([item("ACTIVITY", "DONE"), item("ACTIVITY")], 1))).toBe("2");
    expect(() => sql(save([item("ACTIVITY")], 1))).toThrow(/CONFLICT_REVISION/);
    expect(() => sql(save(Array(5).fill(item("ACTIVITY")), 2))).toThrow(/INVALID_INPUT/);
    expect(sql(save([...Array(4).fill(item("ACTIVITY")), item("ACTIVITY", "CANCELLED")], 2))).toBe("3");
    expect(() => sql(save([item("REVIEW"), item("REVIEW")], 3))).toThrow(/INVALID_INPUT/);
    expect(() => sql(save([item("ACTIVITY")], null, other))).toThrow(/ROADMAP_NOT_ACTIVE/);
  });

  it("archives on goal change, keeps completions and still reconciles the old roadmap's session (TC-15, TC-32)", () => {
    const old = roadmapOf(user);
    const pending = sql(`select practice_session_id from roadmap_launches where roadmap_id='${old}' and purpose='REPEAT' limit 1`);
    expect(() => sql(confirm(user, request()))).toThrow(/CONFLICT_REVISION/);
    const next = JSON.parse(sql(confirm(user, request(), "h", 1)));
    expect(sql(`select status from learner_roadmaps where id='${old}'`)).toBe("ARCHIVED");
    expect(roadmapOf(user)).toBe(next.roadmap_id);
    expect(progressCount(user)).toBe("1");
    expect(() => sql(launch(user, old, stepOf(old, "UNIT_A1_GREETINGS"), "A1_GREETINGS_SPEAKING"))).toThrow(/ROADMAP_NOT_ACTIVE/);

    // The repeat session launched from the archived roadmap finishes later; its activity is already done, so nothing new.
    finish(pending);
    expect(sql(`select sync_roadmap_completions('${user}') ->> 'updated'`)).toBe("0");
    expect(sql(`select count(*) from list_roadmap_launch_states('${user}') where roadmap_id='${old}'`)).toBe("4");
  });
});

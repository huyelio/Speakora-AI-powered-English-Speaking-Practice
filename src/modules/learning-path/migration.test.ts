import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(resolve(process.cwd(), "supabase/migrations/202611050001_learning_path.sql"), "utf8");
const fn = (name: string) => sql.match(new RegExp(`create function public\\.${name}[\\s\\S]*?\\$\\$;`))![0];

describe("learning path migration", () => {
  it("allows one ACTIVE roadmap per learner and replays confirms by request id", () => {
    expect(sql).toMatch(/create unique index learner_roadmaps_one_active on public\.learner_roadmaps\(user_id\) where status = 'ACTIVE'/);
    expect(sql).toMatch(/create table public\.learner_roadmaps[\s\S]*?unique \(user_id, request_id\)/);
    expect(fn("confirm_learner_roadmap")).toMatch(/exception when unique_violation/);
    expect(fn("confirm_learner_roadmap")).toMatch(/raise exception 'CONFLICT_REVISION'/);
  });

  it("counts each activity version once and lets one session complete one activity", () => {
    expect(sql).toMatch(/unique \(user_id, activity_id, activity_version\)/);
    expect(sql).toMatch(/on public\.roadmap_activity_progress\(source_kind, source_session_id\) where source_session_id is not null/);
    expect(sql).toMatch(/completion_source = 'ACKNOWLEDGED' and activity_type in \('VOCAB','GRAMMAR_TIP'\)/);
  });

  it("binds a launch to its session in the transaction that creates it", () => {
    expect(sql).toMatch(/practice_session_id uuid not null unique references public\.practice_sessions/);
    const launch = fn("create_roadmap_practice_session");
    expect(launch).toMatch(/for update/);
    expect(launch).toMatch(/from create_general_practice_session\(p_user_id, v_topic_id, v_question_ids\)/);
    expect(launch).toMatch(/insert into roadmap_launches/);
    expect(launch).not.toMatch(/p_question_ids|p_topic_id/);
  });

  it("syncs only completed, graded, fully transcribed General sessions of the assigned set", () => {
    const sync = fn("sync_roadmap_completions");
    for (const rule of [/s\.user_id = p_user_id/, /s\.mode = 'GENERAL'/, /s\.session_kind is null/, /s\.status = 'COMPLETED'/,
      /a\.assessment_mode = 'GENERAL'/, /= l\.question_codes/, /ua\.status = 'TRANSCRIBED'/, /on conflict do nothing/]) {
      expect(sync).toMatch(rule);
    }
  });

  it("keeps every table and function server-only", () => {
    expect(sql).toMatch(/revoke all on public\.learner_roadmaps, public\.learner_roadmap_steps, public\.roadmap_launches, public\.roadmap_activity_progress from anon, authenticated/);
    for (const signature of [
      "confirm_learner_roadmap\\(uuid, uuid, text, text, text, integer, text, jsonb, integer\\)",
      "update_roadmap_minutes\\(uuid, uuid, integer, integer\\)",
      "create_roadmap_practice_session\\(uuid, uuid, uuid, text, uuid, text, boolean\\)",
      "sync_roadmap_completions\\(uuid\\)",
      "list_roadmap_launch_states\\(uuid\\)",
    ]) {
      expect(sql).toMatch(new RegExp(`revoke all on function public\\.${signature} from public, anon, authenticated`));
      expect(sql).toMatch(new RegExp(`grant execute on function public\\.${signature} to service_role`));
    }
  });
});

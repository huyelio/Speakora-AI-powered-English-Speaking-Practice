import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(resolve(process.cwd(), "supabase/migrations/202611190001_roadmap_rewards.sql"), "utf8");
const fn = (name: string) => sql.match(new RegExp(`create function public\\.${name}[\\s\\S]*?\\$\\$;`))![0];

describe("roadmap rewards migration", () => {
  it("keeps every existing XP rule and adds fixed roadmap amounts", () => {
    expect(sql).toMatch(/event_type in \('ANSWER', 'SESSION', 'DAILY_GOAL', 'FIRST_TOPIC', 'CONVERSATION', 'ROADMAP_ACTIVITY', 'ROADMAP_STEP'\)/);
    for (const rule of ["'ANSWER' and amount = 10", "'SESSION' and amount = 25", "'DAILY_GOAL' and amount = 30", "'FIRST_TOPIC' and amount = 20",
      "'CONVERSATION' and amount = 25", "'ROADMAP_ACTIVITY' and amount = 10", "'ROADMAP_STEP' and amount = 30"]) {
      expect(sql).toContain(`event_type = ${rule}`);
    }
  });

  it("grants each reward once, keyed by activity version and by step", () => {
    const award = fn("award_roadmap_rewards");
    expect(award).toContain("'ROADMAP_ACTIVITY:' || p_user_id || ':' || p_activity_id || ':' || p_activity_version");
    expect(award).toContain("'ROADMAP_STEP:' || p_user_id || ':' || p_step_id");
    expect(award.match(/on conflict \(idempotency_key\) do nothing/g)).toHaveLength(2);
    // The step bonus needs every required tracked activity of the step's own snapshot.
    expect(award).toMatch(/jsonb_array_elements\(s\.snapshot -> 'activities'\)/);
    expect(award).toMatch(/\(a ->> 'required'\)::boolean/);
  });

  it("rewards only the call that records a completion, so old completions are never backfilled", () => {
    const complete = fn("complete_roadmap_activity");
    expect(complete).toMatch(/on conflict do nothing;\s*if found then\s*select \* into v_reward from award_roadmap_rewards/);
    expect(complete).toMatch(/raise exception 'ROADMAP_NOT_ACTIVE'/);
    expect(complete).toMatch(/not in \('VOCAB', 'GRAMMAR_TIP'\)/);
    const sync = fn("sync_roadmap_completions");
    expect(sync).toMatch(/returning activity_id, activity_version, source_session_id/);
    expect(sync).toMatch(/award_roadmap_rewards\(p_user_id, v_row\.step_id/);
    // The completion rules of 202611050001 are unchanged.
    for (const rule of [/s\.user_id = p_user_id/, /s\.mode = 'GENERAL'/, /s\.session_kind is null/, /s\.status = 'COMPLETED'/,
      /a\.assessment_mode = 'GENERAL'/, /= l\.question_codes/, /ua\.status = 'TRANSCRIBED'/]) {
      expect(sync).toMatch(rule);
    }
    expect(sql).not.toMatch(/daily_progress|user_streaks/);
  });

  it("keeps every function server-only", () => {
    for (const signature of ["award_roadmap_rewards\\(uuid, uuid, text, integer\\)", "roadmap_xp_totals\\(uuid\\)",
      "complete_roadmap_activity\\(uuid, uuid, text\\)", "sync_roadmap_completions\\(uuid\\)"]) {
      expect(sql).toMatch(new RegExp(`revoke all on function public\\.${signature} from public, anon, authenticated`));
      expect(sql).toMatch(new RegExp(`grant execute on function public\\.${signature} to service_role`));
    }
  });
});

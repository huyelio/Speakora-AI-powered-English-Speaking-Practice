import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { roadmapGoalCodes } from "./catalog/types";

const sql = readFileSync(resolve(process.cwd(), "supabase/migrations/202611210001_learning_path_report_flows.sql"), "utf8");
const fn = (name: string) => sql.match(new RegExp(`create function public\\.${name}[\\s\\S]*?\\$\\$;`))![0];

describe("learning path report flows migration", () => {
  it("accepts every roadmap goal the app offers", () => {
    for (const goal of roadmapGoalCodes) expect(sql).toMatch(new RegExp(`learner_roadmaps_goal_code_check check \\(goal_code in \\([\\s\\S]*'${goal}'`));
  });

  it("records each review once, knowledge acknowledged and speaking only from a session", () => {
    expect(sql).toMatch(/create table public\.roadmap_review_completions[\s\S]*?unique \(user_id, source_session_id, target_activity_id\)/);
    expect(sql).toMatch(/completion_source = 'ACKNOWLEDGED' and target_type in \('VOCAB','GRAMMAR_TIP'\)/);
    expect(sql).toMatch(/completion_source = 'SOURCE_SESSION' and target_type = 'SPEAKING'/);
    const review = fn("complete_roadmap_review");
    expect(review).toMatch(/raise exception 'ROADMAP_NOT_ACTIVE'/);
    expect(review).toMatch(/l\.practice_session_id = p_source_session_id/);
    expect(review).toMatch(/on conflict do nothing/);
    expect(review).not.toMatch(/award_roadmap_rewards|xp_events/);
  });

  it("launches a speaking review as a new REVIEW session of a graded launch of the same activity", () => {
    expect(sql).toMatch(/purpose = 'REVIEW' and review_source_session_id is not null/);
    const launch = fn("create_roadmap_practice_session");
    expect(launch).toMatch(/l\.practice_session_id = p_review_source_session_id/);
    expect(launch).toMatch(/l\.purpose <> 'REVIEW'/);
    expect(launch).toMatch(/case when v_review then 'REVIEW'/);
  });

  it("records speaking reviews in sync under the same conditions as completions, without XP", () => {
    const sync = fn("sync_roadmap_completions");
    expect(sync).toMatch(/insert into roadmap_review_completions[\s\S]*l\.purpose = 'REVIEW'[\s\S]*s\.status = 'COMPLETED'[\s\S]*= l\.question_codes[\s\S]*ua\.status = 'TRANSCRIBED'/);
    expect(sync).toMatch(/'updated', v_count \+ v_reviews/);
  });

  it("stores one plan per learner and day, saved at the expected revision, with the report's limits", () => {
    expect(sql).toMatch(/create table public\.roadmap_daily_plans[\s\S]*?unique \(user_id, local_date\)/);
    const save = fn("save_roadmap_daily_plan");
    expect(save).toMatch(/r\.status = 'ACTIVE'/);
    expect(save).toMatch(/i ->> 'state' <> 'CANCELLED'\) > 4/);
    expect(save).toMatch(/i ->> 'kind' = 'REVIEW'\) > 1/);
    expect(save).toMatch(/revision = p_expected_revision/);
    expect(save).toMatch(/raise exception 'CONFLICT_REVISION'/);
    expect(sql).toMatch(/revoke all on public\.roadmap_daily_plans from anon, authenticated/);
  });

  it("keeps the new table and functions server-only", () => {
    expect(sql).toMatch(/revoke all on public\.roadmap_review_completions from anon, authenticated/);
    expect(sql).toMatch(/grant execute on function public\.complete_roadmap_review\(uuid, uuid, text, text, uuid\) to service_role/);
  });
});

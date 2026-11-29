import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { reviewSkillTags } from "./catalog/types";

const sql = readFileSync(resolve(process.cwd(), "supabase/migrations/202611290001_pronunciation_review.sql"), "utf8");
const fn = sql.match(/create function public\.complete_roadmap_pronunciation_review[\s\S]*?\$\$;/)![0];

describe("pronunciation review migration", () => {
  it("widens the review checks to every review tag and a pronunciation source", () => {
    for (const tag of reviewSkillTags) expect(sql).toMatch(new RegExp(`roadmap_review_completions_tag_check check \\(tag in \\([^)]*'${tag}'`));
    expect(sql).toMatch(/target_type in \('VOCAB','GRAMMAR_TIP','SPEAKING','PRONUNCIATION'\)/);
    expect(sql).toMatch(/completion_source in \('ACKNOWLEDGED','SOURCE_SESSION','PRONUNCIATION_SESSION'\)/);
    // The old pairs are kept, so existing rows still pass.
    expect(sql).toMatch(/completion_source = 'ACKNOWLEDGED' and target_type in \('VOCAB','GRAMMAR_TIP'\)/);
    expect(sql).toMatch(/completion_source = 'SOURCE_SESSION' and target_type = 'SPEAKING'/);
    expect(sql).toMatch(/completion_source = 'PRONUNCIATION_SESSION' and target_type = 'PRONUNCIATION' and tag = 'PRONUNCIATION'\s+and review_pronunciation_session_id is not null/);
  });

  it("links a review to the pronunciation session that did it, at most once", () => {
    expect(sql).toMatch(/add column review_pronunciation_session_id uuid null references public\.pronunciation_sessions\(id\) on delete set null/);
    expect(sql).toMatch(/create unique index roadmap_review_completions_one_pronunciation_session[\s\S]*?where review_pronunciation_session_id is not null/);
  });

  it("records a review only for a new completed session of the learner holding every word", () => {
    expect(fn).toMatch(/raise exception 'ROADMAP_NOT_ACTIVE'/);
    expect(fn).toMatch(/v_activity ->> 'type' <> 'PRONUNCIATION'/);
    expect(fn).toMatch(/l\.practice_session_id = p_source_session_id/);
    expect(fn).toMatch(/a\.assessment_mode = 'GENERAL'/);
    expect(fn).toMatch(/p\.user_id = p_user_id/);
    expect(fn).toMatch(/p\.status = 'COMPLETED' and p\.created_at > v_source_completed_at/);
    expect(fn).toMatch(/from unnest\(p_item_ids\) wanted\(item_id\)[\s\S]*?i\.vocabulary_item_id = wanted\.item_id/);
    expect(fn).toMatch(/on conflict do nothing/);
    expect(fn).not.toMatch(/award_roadmap_rewards|xp_events/);
  });

  it("is callable by the service role only", () => {
    expect(sql).toMatch(/revoke all on function public\.complete_roadmap_pronunciation_review\(uuid, uuid, text, uuid, uuid, uuid\[\]\) from public, anon, authenticated/);
    expect(sql).toMatch(/grant execute on function public\.complete_roadmap_pronunciation_review\(uuid, uuid, text, uuid, uuid, uuid\[\]\) to service_role/);
  });
});

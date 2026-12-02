import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { PART1_REUSE_LIMIT } from "./input";

const sql = readFileSync(resolve(process.cwd(), "supabase/migrations/202612020002_admin_ielts_test_sets.sql"), "utf8");
const draftFix = readFileSync(resolve(process.cwd(), "supabase/migrations/202612030001_ielts_new_questions_draft.sql"), "utf8");
const fn = (name: string) => sql.match(new RegExp(`create (?:or replace )?function public\\.${name}[\\s\\S]*?\\$\\$;`))![0];

describe("admin IELTS test sets migration", () => {
  it("caps Part 1 sharing with the same limit as the form and keeps cue card clusters to one set", () => {
    const save = fn("admin_save_ielts_test_set");
    expect(save).toMatch(new RegExp(`test_set_id <> v_id\\) >= ${PART1_REUSE_LIMIT} then\\s*raise exception 'CLUSTER_LIMIT'`));
    expect(save).toMatch(/group_id = v_group_id and test_set_id <> v_id\) then\s*raise exception 'CLUSTER_IN_USE'/);
    expect(save).toMatch(/g\.group_type = 'TOPIC_SET'/);
    expect(save).toMatch(/g\.group_type = 'CUE_CARD_SET'/);
  });

  it("keeps visible sets publishable and checks the version", () => {
    const save = fn("admin_save_ielts_test_set");
    expect(save).toMatch(/v_current\.version is distinct from p_expected_version then\s*raise exception 'VERSION_CONFLICT'/);
    expect(save).toMatch(/v_current\.status <> 'DRAFT' and not ielts_test_set_publishable\(v_id\) then\s*raise exception 'NOT_PUBLISHABLE'/);
  });

  it("creates new questions as drafts and activates them only when the set is published", () => {
    // The live questions_status_check has no REVIEW, so the later migration replaces the function with DRAFT.
    expect(draftFix).toMatch(/create or replace function public\.admin_add_ielts_cluster_question[\s\S]*'DRAFT', 1,/);
    expect(draftFix).not.toMatch(/'REVIEW'/);
    const status = fn("admin_set_ielts_test_set_status");
    expect(status).toMatch(/not ielts_test_set_publishable\(p_set_id\) then\s*raise exception 'NOT_PUBLISHABLE'/);
    expect(status).toMatch(/update questions q set status = 'ACTIVE'[\s\S]*q\.status in \('REVIEW', 'DRAFT'\)/);
    expect(status).toMatch(/'activated_questions'/);
  });

  it("audits every write in the same transaction", () => {
    for (const action of ["IELTS_SET_CREATE", "IELTS_SET_UPDATE", "IELTS_SET_STATUS", "IELTS_SET_DELETE", "QUESTION_CREATE"]) {
      expect(sql).toMatch(new RegExp(`write_admin_audit\\(\\s*p_actor, '${action}'`));
    }
    expect(fn("admin_delete_ielts_test_set")).toMatch(/<> 'DRAFT'\s*or exists \(select 1 from practice_sessions where test_set_id = p_set_id\) then\s*raise exception 'IN_USE'/);
  });

  it("grants only the entry points to the service role", () => {
    for (const signature of ["admin_save_ielts_test_set(uuid, uuid, integer, jsonb)", "admin_set_ielts_test_set_status(uuid, uuid, text)", "admin_delete_ielts_test_set(uuid, uuid)"]) {
      const escaped = signature.replace(/[()[\]]/g, "\\$&");
      expect(sql).toMatch(new RegExp(`revoke all on function public\\.${escaped} from public, anon, authenticated`));
      expect(sql).toMatch(new RegExp(`grant execute on function public\\.${escaped} to service_role`));
    }
    expect(sql).not.toMatch(/grant execute on function public\.admin_create_ielts_cluster/);
    expect(sql).not.toMatch(/grant execute on function public\.admin_add_ielts_cluster_question/);
  });
});

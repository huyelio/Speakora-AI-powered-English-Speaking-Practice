import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(resolve(process.cwd(), "supabase/migrations", file), "utf8");
const roles = read("202611040001_admin_roles_audit.sql");
const questions = read("202611040002_admin_question_rpcs.sql");
const importSql = read("202611040003_admin_import_questions.sql");
const stats = read("202611040004_admin_dashboard_stats.sql");
const all = [roles, questions, importSql, stats];

describe("admin migrations", () => {
  it("keeps one ADMIN role in its own table, readable only by the service role", () => {
    expect(roles).toMatch(/create table public\.user_roles \(\s*user_id uuid primary key references auth\.users\(id\) on delete cascade/);
    expect(roles).toMatch(/role text not null check \(role in \('ADMIN'\)\)/);
    expect(roles).toMatch(/alter table public\.user_roles enable row level security/);
    expect(roles).toMatch(/revoke all on public\.user_roles from anon, authenticated/);
  });

  it("makes the audit log append-only and independent of account deletion", () => {
    expect(roles).toMatch(/actor_user_id uuid null,/);
    expect(roles).toMatch(/before update or delete on public\.admin_audit_logs/);
    expect(roles).toMatch(/raise exception 'admin_audit_logs is append-only'/);
    expect(roles).toMatch(/revoke all on public\.admin_audit_logs from anon, authenticated/);
  });

  it("bumps the version on edit, checks it optimistically and audits in the same function", () => {
    expect(questions).toMatch(/if v_current\.version <> p_expected_version then\s*raise exception 'VERSION_CONFLICT'/);
    expect(questions).toMatch(/version = version \+ 1/);
    expect(questions).toMatch(/write_admin_audit\(p_actor, 'QUESTION_UPDATE'/);
    expect(questions).toMatch(/write_admin_audit\(p_actor, 'QUESTION_CREATE'/);
    // Status is not content: hiding never bumps the version.
    const status = questions.match(/create function public\.admin_set_question_status[\s\S]*?\$\$;/)![0];
    expect(status).not.toMatch(/version/);
    expect(status).toMatch(/'QUESTION_STATUS'/);
  });

  it("never deletes questions", () => {
    for (const sql of all) expect(sql).not.toMatch(/delete from (public\.)?questions\b/);
  });

  it("imports without re-activating, renaming or re-statusing existing content", () => {
    expect(importSql).toMatch(/on conflict \(mode_id, slug\) do nothing/);
    expect(importSql).toMatch(/on conflict \(code\) do nothing/);
    expect(importSql).not.toMatch(/is_active\s*=\s*true/);
    const update = importSql.match(/update questions\s+set([\s\S]*?)where id = v_question_id/)![1];
    expect(update).not.toMatch(/\bstatus\b/);
    expect(importSql).toMatch(/= any\(coalesce\(p_overwrite_codes, '\{\}'\)\)/);
    expect(importSql).toMatch(/'QUESTION_IMPORT'/);
  });

  it("buckets dashboard days in Vietnam time and counts every session kind", () => {
    expect(stats).toMatch(/date_trunc\('day', now\(\) at time zone 'Asia\/Ho_Chi_Minh'\)/);
    for (const table of ["practice_sessions", "pronunciation_sessions", "vocabulary_sessions", "conversation_sessions"]) {
      expect(stats).toContain(`from ${table} s`);
    }
    expect(stats).toMatch(/processing_jobs where status = 'FAILED'/);
  });

  it("exposes every admin RPC to the service role only", () => {
    const functions = [
      ["write_admin_audit", "uuid, text, text, text, jsonb, jsonb, jsonb", roles],
      ["admin_save_question", "uuid, uuid, integer, jsonb, jsonb", questions],
      ["admin_set_question_status", "uuid, uuid, text", questions],
      ["admin_import_questions", "uuid, jsonb, text\\[\\], jsonb", importSql],
      ["admin_dashboard_stats", "integer", stats],
    ] as const;
    for (const [name, args, sql] of functions) {
      expect(sql).toMatch(new RegExp(`revoke all on function public\\.${name}\\(${args}\\) from public, anon, authenticated`));
      expect(sql).toMatch(new RegExp(`grant execute on function public\\.${name}\\(${args}\\) to service_role`));
    }
    for (const sql of all) expect(sql).not.toMatch(/to authenticated/);
    expect(questions.match(/security definer/g)?.length).toBe(4);
  });
});

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(resolve(process.cwd(), "supabase/migrations/202611150001_grammar_library.sql"), "utf8");
const fn = (name: string) => sql.match(new RegExp(`create function public\\.${name}[\\s\\S]*?\\$\\$;`))![0];

describe("grammar library migration", () => {
  it("keeps both tables private behind RLS", () => {
    expect(sql).toMatch(/alter table public\.grammar_items enable row level security/);
    expect(sql).toMatch(/alter table public\.grammar_progress enable row level security/);
    expect(sql).toMatch(/revoke all on public\.grammar_items, public\.grammar_progress from anon, authenticated/);
    expect(sql).toMatch(/unique \(user_id, grammar_item_id\)/);
  });

  it("checks the version on update, raises it and never changes the slug", () => {
    const save = fn("admin_save_grammar_item");
    expect(save).toMatch(/v_current\.version is distinct from p_expected_version then\s*raise exception 'VERSION_CONFLICT'/);
    expect(save).toMatch(/version = version \+ 1/);
    const update = save.match(/update grammar_items\s+set([\s\S]*?)where id = v_id;/)![1];
    expect(update).not.toMatch(/slug|status/);
    expect(save).toMatch(/raise exception 'DUPLICATE_SLUG'/);
  });

  it("keeps a visible lesson publishable and never moves a lesson back to DRAFT", () => {
    expect(fn("admin_save_grammar_item")).toMatch(/v_current\.status <> 'DRAFT' and not grammar_publishable/);
    const status = fn("admin_set_grammar_status");
    expect(status).toMatch(/if v_status not in \('PUBLISHED', 'ARCHIVED'\)/);
    expect(status).toMatch(/v_status = 'PUBLISHED' and not grammar_publishable/);
  });

  it("deletes only an unused DRAFT", () => {
    expect(fn("admin_delete_grammar_item")).toMatch(/v_before\.status <> 'DRAFT' or exists \(select 1 from grammar_progress[\s\S]*raise exception 'IN_USE'/);
  });

  it("audits every write in the same function", () => {
    expect(fn("admin_save_grammar_item")).toMatch(/'GRAMMAR_CREATE'[\s\S]*'GRAMMAR_UPDATE'/);
    expect(fn("admin_set_grammar_status")).toMatch(/'GRAMMAR_STATUS'/);
    expect(fn("admin_delete_grammar_item")).toMatch(/'GRAMMAR_DELETE'/);
  });

  it("grants the RPCs to the service role only", () => {
    for (const name of ["admin_save_grammar_item", "admin_set_grammar_status", "admin_delete_grammar_item", "admin_grammar_usage"]) {
      expect(sql).toMatch(new RegExp(`revoke all on function public\\.${name}\\([^)]*\\) from public, anon, authenticated`));
      expect(sql).toMatch(new RegExp(`grant execute on function public\\.${name}\\([^)]*\\) to service_role`));
    }
  });
});

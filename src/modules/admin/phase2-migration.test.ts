import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(resolve(process.cwd(), "supabase/migrations", file), "utf8");
const topics = read("202611040006_admin_topics.sql");
const vocabulary = read("202611040007_admin_vocabulary.sql");
const learners = read("202611040008_admin_learners.sql");
const fn = (sql: string, name: string) => sql.match(new RegExp(`create (?:or replace )?function public\\.${name}[\\s\\S]*?\\$\\$;`))![0];

describe("admin topics migration", () => {
  it("never changes slug or mode on update and starts new topics hidden", () => {
    const update = topics.match(/update topics\s+set([\s\S]*?)where id = p_topic_id;/)![1];
    expect(update).not.toMatch(/slug|mode_id/);
    expect(topics).toMatch(/coalesce\(\(p_fields->>'is_active'\)::boolean, false\)/);
    expect(topics).toMatch(/raise exception 'DUPLICATE_SLUG'/);
  });

  it("audits create, update and real visibility changes only", () => {
    expect(topics).toMatch(/'TOPIC_CREATE'/);
    expect(topics).toMatch(/'TOPIC_UPDATE'/);
    expect(fn(topics, "admin_set_topic_active")).toMatch(/is distinct from p_active then[\s\S]*'TOPIC_VISIBILITY'/);
  });
});

describe("admin vocabulary migration", () => {
  it("checks CEFR against level, the General mode and updated_at", () => {
    expect(vocabulary).toMatch(/or not admin_cefr_matches\(v_level, v_cefr\)/);
    expect(vocabulary).toMatch(/m\.code = 'GENERAL'/);
    expect(vocabulary).toMatch(/v_current\.updated_at is distinct from p_expected_updated_at then\s*raise exception 'VERSION_CONFLICT'/);
  });

  it("imports without re-activating words and overwrites only ticked keys", () => {
    const overwrite = fn(vocabulary, "admin_import_vocabulary").match(/update vocabulary_items\s+set([\s\S]*?)where id = v_existing\.id/)![1];
    expect(overwrite).not.toMatch(/\bstatus\b/);
    expect(vocabulary).toMatch(/\(\(v_row->>'source'\) \|\| '::' \|\| \(v_row->>'source_ref'\)\) = any\(coalesce\(p_overwrite_keys, '\{\}'\)\)/);
    expect(vocabulary).toMatch(/'VOCAB_IMPORT'/);
  });
});

describe("admin learners migration", () => {
  it("keeps locks server-only and refuses self, admin and duplicate locks", () => {
    expect(learners).toMatch(/alter table public\.user_account_locks enable row level security/);
    expect(learners).toMatch(/revoke all on public\.user_account_locks from anon, authenticated/);
    const lock = fn(learners, "admin_lock_user");
    expect(lock).toMatch(/if p_actor = p_user_id then\s*raise exception 'CANNOT_LOCK_SELF'/);
    expect(lock).toMatch(/from user_roles where user_id = p_user_id\) then\s*raise exception 'CANNOT_LOCK_ADMIN'/);
    expect(lock).toMatch(/raise exception 'ALREADY_LOCKED'/);
    expect(lock).toMatch(/'USER_LOCK'/);
    expect(fn(learners, "admin_unlock_user")).toMatch(/'USER_UNLOCK'/);
  });

  it("hides locked learners from the leaderboard without changing its shape", () => {
    const board = fn(learners, "get_weekly_leaderboard");
    expect(board).toMatch(/and not exists \(select 1 from user_account_locks l where l\.user_id = t\.user_id\)/);
    expect(board).toMatch(/where p\.show_on_leaderboard and t\.xp > 0/);
    expect(board.match(/returns table \(([\s\S]*?)\)\s*language/)![1]).not.toMatch(/user_id/);
  });
});

describe("phase 2 grants", () => {
  it("grants every new RPC to the service role only", () => {
    const signatures: [string, string][] = [
      [topics, "admin_list_topics\\(\\)"],
      [topics, "admin_save_topic\\(uuid, uuid, jsonb\\)"],
      [topics, "admin_set_topic_active\\(uuid, uuid, boolean\\)"],
      [vocabulary, "admin_vocabulary_usage\\(uuid\\)"],
      [vocabulary, "admin_save_vocabulary_item\\(uuid, uuid, timestamptz, jsonb\\)"],
      [vocabulary, "admin_set_vocabulary_status\\(uuid, uuid, text\\)"],
      [vocabulary, "admin_import_vocabulary\\(uuid, jsonb, text\\[\\], jsonb\\)"],
      [learners, "admin_list_learners\\(text, text, integer, integer\\)"],
      [learners, "admin_get_learner\\(uuid\\)"],
      [learners, "admin_lock_user\\(uuid, uuid, text\\)"],
      [learners, "admin_unlock_user\\(uuid, uuid\\)"],
      [learners, "get_weekly_leaderboard\\(uuid, integer\\)"],
    ];
    for (const [sql, signature] of signatures) {
      expect(sql).toMatch(new RegExp(`revoke all on function public\\.${signature} from public, anon, authenticated`));
      expect(sql).toMatch(new RegExp(`grant execute on function public\\.${signature} to service_role`));
    }
    for (const sql of [topics, vocabulary, learners]) expect(sql).not.toMatch(/to authenticated/);
  });
});

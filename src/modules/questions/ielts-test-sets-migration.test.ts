import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parseCsv } from "./csv";

const sql = readFileSync(resolve(process.cwd(), "supabase/migrations/202612020001_ielts_test_sets.sql"), "utf8");
const fn = (name: string) => sql.match(new RegExp(`create (?:or replace )?function public\\.${name}[\\s\\S]*?\\$\\$;`))![0];

describe("IELTS test sets migration", () => {
  it("keeps a cue card cluster in one set and one cue card per set", () => {
    expect(sql).toMatch(/create unique index \w+ on public\.ielts_test_set_groups\(test_set_id\) where part = 'PART_2_3'/);
    expect(sql).toMatch(/create unique index \w+ on public\.ielts_test_set_groups\(group_id\) where part = 'PART_2_3'/);
    expect(sql).toMatch(/add column test_set_id uuid null references public\.ielts_test_sets\(id\) on delete restrict/);
  });

  it("creates sessions only from a published set and its clusters", () => {
    const rpc = fn("create_ielts_practice_session");
    expect(rpc).toMatch(/p_test_set_id and status = 'PUBLISHED'[\s\S]*raise exception 'IELTS_TEST_SET_UNAVAILABLE'/);
    expect(rpc).toMatch(/g\.part = case when selected\.sequence_no <= 2 then 'PART_1' else 'PART_2_3' end/);
    expect(rpc).toMatch(/count\(distinct q\.group_id\) from questions q where q\.id in \(p_question_ids\[1\], p_question_ids\[2\]\)\) <> 1/);
    expect(rpc).toMatch(/insert into practice_sessions\(mode,user_id,guest_session_id,question_count,test_set_id\)/);
    expect(rpc).toMatch(/perform public\.claim_guest_session_slot\(p_guest_session_id\)/);
  });

  it("seeds without taking questions out of other groups", () => {
    expect(sql).toMatch(/where q\.id = s\.question_id and \(q\.group_id is null or q\.group_id = g\.id\)/);
    expect(sql).toMatch(/status = 'DRAFT' and ielts_test_set_publishable\(id\)/);
  });

  it("grants the functions to the service role only", () => {
    for (const signature of ["ielts_test_set_publishable(uuid)", "create_ielts_practice_session(text, uuid[], uuid, uuid, uuid)"]) {
      const escaped = signature.replace(/[()[\]]/g, "\\$&");
      expect(sql).toMatch(new RegExp(`revoke all on function public\\.${escaped} from public, anon, authenticated`));
      expect(sql).toMatch(new RegExp(`grant execute on function public\\.${escaped} to service_role`));
    }
  });
});

describe("raw_data/IELTS Test.csv clusters", () => {
  // A re-import overwrites questions.group_id, so the CSV must name the same clusters the migration seeds.
  const rows = parseCsv(readFileSync(resolve(process.cwd(), "raw_data/IELTS Test.csv"), "utf8"));

  it("uses the migration's cluster codes and group order", () => {
    expect(rows.length).toBeGreaterThan(0);
    const sequence = new Map<string, number>();
    for (const row of [...rows].sort((a, b) => String(a.code).localeCompare(String(b.code)))) {
      const [, set, part] = String(row.code).match(/^IELTS_(T\d+)_P([123])_\d+$/)!;
      const expected = part === "1" ? `IELTS_${set}_P1_${String(row.topic).toUpperCase().replaceAll("-", "_")}` : `IELTS_${set}_P23`;
      expect(row.group_code).toBe(expected);
      expect(row.group_type).toBe(part === "1" ? "TOPIC_SET" : "CUE_CARD_SET");
      sequence.set(expected, (sequence.get(expected) ?? 0) + 1);
      expect(Number(row.sequence)).toBe(sequence.get(expected));
    }
  });
});

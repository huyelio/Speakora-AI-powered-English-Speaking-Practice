import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { expiredGuestResponse, GUEST_EXPIRED_MESSAGE, readGuestToken } from "./cookie";

const sql = readFileSync(resolve(process.cwd(), "supabase/migrations/202611160001_guest_sessions.sql"), "utf8");
const fn = (name: string) => sql.match(new RegExp(`create (?:or replace )?function public\\.${name}[\\s\\S]*?(?:end;\\n\\$\\$;|end \\$\\$;)`))![0];

describe("guest cookie", () => {
  it("reads the guest token among other cookies", () => {
    const request = new Request("http://localhost", { headers: { cookie: "a=1; speakora_guest=abc%2Bdef; b=2" } });
    expect(readGuestToken(request)).toBe("abc+def");
    expect(readGuestToken(new Request("http://localhost"))).toBe("");
  });

  it("explains an expired guest only when there is a guest cookie", async () => {
    const response = expiredGuestResponse(new Request("http://localhost", { headers: { cookie: "speakora_guest=x" } }))!;
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: GUEST_EXPIRED_MESSAGE, code: "GUEST_EXPIRED" });
    expect(expiredGuestResponse(new Request("http://localhost"))).toBeNull();
  });
});

describe("guest sessions migration", () => {
  it("stores only a hash, expires after 24 hours and stays private", () => {
    expect(sql).toMatch(/token_hash text not null unique check \(token_hash ~ '\^\[0-9a-f\]\{64\}\$'\)/);
    expect(sql).toMatch(/expires_at timestamptz not null default \(now\(\) \+ interval '24 hours'\)/);
    expect(sql).toMatch(/status in \('ACTIVE', 'EXPIRED', 'PURGING'\)/);
    expect(sql).toMatch(/alter table public\.guest_sessions enable row level security/);
    expect(sql).toMatch(/revoke all on public\.guest_sessions from anon, authenticated/);
  });

  it("gives every practice session exactly one owner, deleted with its guest session", () => {
    expect(sql).toMatch(/guest_session_id uuid null references public\.guest_sessions\(id\) on delete cascade/);
    expect(sql).toMatch(/check \(num_nonnulls\(user_id, guest_token_hash, guest_session_id\) = 1\)/);
  });

  it("refuses an expired or purging guest and caps a guest at three sessions, under a row lock", () => {
    const claim = fn("claim_guest_session_slot");
    expect(claim).toMatch(/for update/);
    expect(claim).toMatch(/v_guest\.status <> 'ACTIVE' or v_guest\.expires_at <= now\(\)[\s\S]*'GUEST_EXPIRED'/);
    expect(claim).toMatch(/>= 3 then\s*raise exception 'GUEST_LIMIT'/);
  });

  it("lets a guest create only a Quick Check or an IELTS session, through the slot check", () => {
    const general = fn("create_general_practice_session");
    expect(general).toMatch(/p_session_kind is distinct from 'QUICK_CHECK' then\s*raise exception 'GUEST_NOT_ALLOWED'/);
    expect(general).toMatch(/perform public\.claim_guest_session_slot\(p_guest_session_id\)/);
    expect(general).toMatch(/insert into public\.practice_sessions\(user_id, guest_session_id,/);
    const ielts = fn("create_ielts_practice_session");
    expect(ielts).toMatch(/p_token_hash is not null or \(p_user_id is null\) = \(p_guest_session_id is null\)/);
    expect(ielts).toMatch(/perform public\.claim_guest_session_slot\(p_guest_session_id\)/);
  });

  it("marks expired guests PURGING before any row is deleted", () => {
    const purge = fn("begin_guest_purge");
    expect(purge).toMatch(/update guest_sessions set status = 'PURGING'/);
    expect(purge).toMatch(/expires_at <= now\(\)/);
    expect(purge).not.toMatch(/delete/);
  });

  it("grants the functions to the service role only", () => {
    for (const signature of ["claim_guest_session_slot(uuid)", "begin_guest_purge(integer)", "create_general_practice_session(uuid, uuid, uuid[], text, uuid)", "create_ielts_practice_session(text, uuid[], uuid, uuid)"]) {
      const escaped = signature.replace(/[()[\]]/g, "\\$&");
      expect(sql).toMatch(new RegExp(`revoke all on function public\\.${escaped} from public, anon, authenticated`));
      expect(sql).toMatch(new RegExp(`grant execute on function public\\.${escaped} to service_role`));
    }
  });
});

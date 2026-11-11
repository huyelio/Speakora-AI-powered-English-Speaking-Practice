import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSupabaseAdminClient, rpc } = vi.hoisted(() => ({ getSupabaseAdminClient: vi.fn(), rpc: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("../../lib/supabase/server", () => ({ getSupabaseAdminClient }));

import { AdminError } from "./errors";
import { listJobs, retrySessionJobs } from "./jobs";
import { jobFiltersQuery, readJobFilters } from "./jobs-filters";

const migration = readFileSync(resolve(process.cwd(), "supabase/migrations/202611040005_admin_jobs.sql"), "utf8");

describe("admin jobs migration", () => {
  it("delegates retry to the existing atomic RPC and audits only real retries", () => {
    expect(migration).toMatch(/v_retried := retry_failed_processing_jobs\(p_session_id\)/);
    expect(migration).toMatch(/if v_retried > 0 then\s*perform write_admin_audit\(\s*p_actor, 'JOBS_RETRY'/);
    expect(migration).toMatch(/raise exception 'NOT_FOUND'/);
  });

  it("reads owners from auth.users and buckets dates in Vietnam time", () => {
    expect(migration).toMatch(/left join auth\.users u on u\.id = s\.user_id/);
    expect(migration).toMatch(/p_from::timestamp at time zone 'Asia\/Ho_Chi_Minh'/);
    expect(migration).toMatch(/limit least\(greatest\(coalesce\(p_limit, 25\), 1\), 100\)/);
  });

  it("grants both RPCs to the service role only", () => {
    for (const signature of ["admin_list_jobs\\(text, text, date, date, text, integer, integer\\)", "admin_retry_session_jobs\\(uuid, uuid\\)"]) {
      expect(migration).toMatch(new RegExp(`revoke all on function public\\.${signature} from public, anon, authenticated`));
      expect(migration).toMatch(new RegExp(`grant execute on function public\\.${signature} to service_role`));
    }
    expect(migration).not.toMatch(/to authenticated/);
  });
});

describe("readJobFilters", () => {
  it("defaults to failed jobs and treats ALL as every status", () => {
    expect(readJobFilters(new URLSearchParams())).toMatchObject({ status: "FAILED", type: null, page: 1, pageSize: 25 });
    expect(readJobFilters(new URLSearchParams("status=all&type=stt")).status).toBeNull();
    expect(readJobFilters(new URLSearchParams("type=stt")).type).toBe("STT");
  });

  it("strips LIKE wildcards from search and rejects unknown values", () => {
    expect(readJobFilters(new URLSearchParams("q=100%_done\\")).q).toBe("100 done");
    for (const query of ["status=DONE", "type=TTS", "from=2026-13-40", "to=yesterday", "page=0"]) {
      expect(() => readJobFilters(new URLSearchParams(query))).toThrow(AdminError);
    }
  });

  it("keeps ALL explicit in links because an empty status means FAILED", () => {
    expect(jobFiltersQuery(readJobFilters(new URLSearchParams("status=ALL&q=timeout")), 2)).toBe("status=ALL&q=timeout&page=2");
    expect(jobFiltersQuery(readJobFilters(new URLSearchParams()))).toBe("status=FAILED");
  });
});

describe("admin jobs repository", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getSupabaseAdminClient.mockReturnValue({ rpc });
  });

  it("passes filters and paging to the RPC and maps rows", async () => {
    rpc.mockResolvedValue({
      data: { total: 30, items: [{ id: "j1", session_id: "s1", job_type: "STT", status: "FAILED", attempt_count: 3, max_attempts: 3, error_message: "timeout", created_at: "a", updated_at: "b", session_status: "FAILED", session_mode: "IELTS", is_guest: false, owner_email: "x@y.z" }] },
      error: null,
    });
    const result = await listJobs(readJobFilters(new URLSearchParams("type=ASSESSMENT&from=2026-11-01&page=2")));
    expect(rpc).toHaveBeenCalledWith("admin_list_jobs", { p_status: "FAILED", p_job_type: "ASSESSMENT", p_from: "2026-11-01", p_to: null, p_q: null, p_limit: 25, p_offset: 25 });
    expect(result).toMatchObject({ total: 30, page: 2, items: [{ sessionId: "s1", attempts: 3, ownerEmail: "x@y.z", isGuest: false }] });
  });

  it("returns the retried count, and refuses a session with nothing to retry", async () => {
    rpc.mockResolvedValueOnce({ data: { retried: 2 }, error: null });
    await expect(retrySessionJobs("admin-1", "s1")).resolves.toEqual({ retried: 2 });
    expect(rpc).toHaveBeenCalledWith("admin_retry_session_jobs", { p_actor: "admin-1", p_session_id: "s1" });

    rpc.mockResolvedValueOnce({ data: { retried: 0 }, error: null });
    await expect(retrySessionJobs("admin-1", "s1")).rejects.toMatchObject({ code: "NOT_RETRYABLE", status: 409 });

    rpc.mockResolvedValueOnce({ data: null, error: { message: "NOT_FOUND" } });
    await expect(retrySessionJobs("admin-1", "s1")).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
  });
});

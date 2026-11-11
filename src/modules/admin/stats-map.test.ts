import { describe, expect, it } from "vitest";
import { auditRange, readAuditFilters } from "./audit-filters";
import { AdminError } from "./errors";
import { compareWithYesterday, mapDashboardStats, readStatWindow } from "./stats-map";

describe("mapDashboardStats", () => {
  it("fills every day of the window, across a month end, and sums kinds", () => {
    const stats = mapDashboardStats({
      from: "2026-10-30", days: 4, learners_total: 12, learners_new: 2, active_learners: 5, failed_jobs_total: 3, failed_jobs_window: 1,
      sessions_per_day: [
        { day: "2026-10-31", kind: "PRACTICE", sessions: 2 },
        { day: "2026-10-31", kind: "CONVERSATION", sessions: 1 },
        { day: "2026-11-02", kind: "VOCABULARY", sessions: 4 },
        { day: "2026-12-01", kind: "PRACTICE", sessions: 9 },
      ],
    });
    expect(stats.perDay.map((day) => [day.day, day.total])).toEqual([["2026-10-30", 0], ["2026-10-31", 3], ["2026-11-01", 0], ["2026-11-02", 4]]);
    expect(stats.perDay[1]).toMatchObject({ PRACTICE: 2, CONVERSATION: 1, VOCABULARY: 0 });
    expect(stats).toMatchObject({ learnersTotal: 12, failedJobsWindow: 1, failedJobsTotal: 3 });
  });

  it("accepts only the offered windows", () => {
    expect(readStatWindow(null)).toBe(30);
    expect(readStatWindow("7")).toBe(7);
    expect(() => readStatWindow("365")).toThrow(AdminError);
  });
});

describe("audit filters", () => {
  it("turns an inclusive Vietnam-time day range into created_at bounds", () => {
    const filters = readAuditFilters(new URLSearchParams("action=question_update&from=2026-10-31&to=2026-10-31"));
    expect(filters.action).toBe("QUESTION_UPDATE");
    expect(auditRange(filters)).toEqual({ fromInstant: "2026-10-31T00:00:00+07:00", toInstant: "2026-11-01T00:00:00+07:00" });
  });

  it("rejects malformed values", () => {
    for (const query of ["actor=me", "from=31/10/2026", "action=drop table", "page=-1"]) {
      expect(() => readAuditFilters(new URLSearchParams(query))).toThrow(AdminError);
    }
  });
});

describe("compareWithYesterday", () => {
  const day = (total: number, PRACTICE = total) => ({ day: "x", total, PRACTICE, PRONUNCIATION: 0, VOCABULARY: 0, CONVERSATION: 0 });

  it("compares the last two days of the window", () => {
    expect(compareWithYesterday([day(9), day(4), day(6)])).toEqual({ today: 6, yesterday: 4, change: 50 });
    expect(compareWithYesterday([day(4), day(3)], "PRACTICE")).toEqual({ today: 3, yesterday: 4, change: -25 });
  });

  it("has no percentage when yesterday was zero", () => {
    expect(compareWithYesterday([day(0), day(5)])).toEqual({ today: 5, yesterday: 0, change: null });
    expect(compareWithYesterday([])).toEqual({ today: 0, yesterday: 0, change: null });
  });
});

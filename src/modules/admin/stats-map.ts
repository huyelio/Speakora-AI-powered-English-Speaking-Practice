import { AdminError } from "./errors";

export const STAT_WINDOWS = [7, 30, 90] as const;
export type StatWindow = (typeof STAT_WINDOWS)[number];
export const SESSION_KINDS = ["PRACTICE", "PRONUNCIATION", "VOCABULARY", "CONVERSATION"] as const;
export type SessionKind = (typeof SESSION_KINDS)[number];

export type DayStats = { day: string; total: number } & Record<SessionKind, number>;

export type DashboardStats = {
  from: string;
  days: number;
  learnersTotal: number;
  learnersNew: number;
  activeLearners: number;
  failedJobsTotal: number;
  failedJobsWindow: number;
  perDay: DayStats[];
};

export function readStatWindow(value: string | null | undefined): StatWindow {
  if (!value) return 30;
  const days = Number(value);
  if (!(STAT_WINDOWS as readonly number[]).includes(days)) throw new AdminError("INVALID_INPUT", "Khoảng thời gian chưa hợp lệ.");
  return days as StatWindow;
}

function addDays(day: string, offset: number) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

/** The RPC only returns days that had sessions; the dashboard needs every day of the window. */
export function mapDashboardStats(raw: Record<string, any>): DashboardStats {
  const days = Number(raw.days);
  const from = String(raw.from);
  const byDay = new Map<string, DayStats>();
  for (let offset = 0; offset < days; offset += 1) {
    const day = addDays(from, offset);
    byDay.set(day, { day, total: 0, PRACTICE: 0, PRONUNCIATION: 0, VOCABULARY: 0, CONVERSATION: 0 });
  }
  for (const entry of raw.sessions_per_day ?? []) {
    const day = byDay.get(String(entry.day));
    if (!day || !(SESSION_KINDS as readonly string[]).includes(entry.kind)) continue;
    day[entry.kind as SessionKind] += Number(entry.sessions);
    day.total += Number(entry.sessions);
  }
  return {
    from,
    days,
    learnersTotal: Number(raw.learners_total),
    learnersNew: Number(raw.learners_new),
    activeLearners: Number(raw.active_learners),
    failedJobsTotal: Number(raw.failed_jobs_total),
    failedJobsWindow: Number(raw.failed_jobs_window),
    perDay: [...byDay.values()],
  };
}

export type DayComparison = { today: number; yesterday: number; /** Percent change, or null when yesterday was 0. */ change: number | null };

/** perDay ends with today (Vietnam time), so the last two entries are today and yesterday. */
export function compareWithYesterday(perDay: DayStats[], kind: SessionKind | "total" = "total"): DayComparison {
  const today = perDay.at(-1)?.[kind] ?? 0;
  const yesterday = perDay.at(-2)?.[kind] ?? 0;
  return { today, yesterday, change: yesterday === 0 ? null : Math.round(((today - yesterday) / yesterday) * 100) };
}

export type FailedJob = {
  id: string;
  sessionId: string;
  jobType: string;
  errorMessage: string | null;
  attempts: number;
  failedAt: string;
};

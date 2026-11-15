import { describe, expect, it, vi } from "vitest";
import { guestOwnerExpired, runGuestCleanup, type GuestCleanupDatabase } from "./guest-cleanup";

const now = new Date("2026-11-16T12:00:00Z");

function fakeDb(overrides: Partial<GuestCleanupDatabase> = {}) {
  const events: string[] = [];
  const db: GuestCleanupDatabase = {
    beginPurge: vi.fn(async () => ["g1"]),
    listGuestAudio: vi.fn(async () => [
      { bucket: "speaking-answers", path: "a.webm" },
      { bucket: "speaking-answers", path: "b.webm" },
    ]),
    deleteGuestSession: vi.fn(async (id) => { events.push(`delete-guest:${id}`); }),
    listLegacyGuestPracticeSessions: vi.fn(async () => ["p1"]),
    listPracticeSessionAudio: vi.fn(async () => [{ bucket: "speaking-answers", path: "legacy.webm" }]),
    deleteLegacyPracticeSession: vi.fn(async (id) => { events.push(`delete-legacy:${id}`); }),
    removeAudio: vi.fn(async (bucket, paths) => { events.push(`remove:${bucket}:${paths.join(",")}`); }),
    ...overrides,
  };
  return { db, events };
}

describe("runGuestCleanup", () => {
  it("deletes audio before rows, for guest sessions and for legacy guest rows older than a day", async () => {
    const { db, events } = fakeDb();
    expect(await runGuestCleanup(db, now)).toEqual({ purged: 1, legacy: 1, failed: 0 });
    expect(events).toEqual([
      "remove:speaking-answers:a.webm,b.webm",
      "delete-guest:g1",
      "remove:speaking-answers:legacy.webm",
      "delete-legacy:p1",
    ]);
    expect(db.listLegacyGuestPracticeSessions).toHaveBeenCalledWith("2026-11-15T12:00:00.000Z", 20);
  });

  it("keeps the rows PURGING when Storage fails, so the files are not orphaned", async () => {
    const { db } = fakeDb({ removeAudio: vi.fn(async () => { throw new Error("storage down"); }) });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await runGuestCleanup(db, now)).toEqual({ purged: 0, legacy: 0, failed: 2 });
    expect(db.deleteGuestSession).not.toHaveBeenCalled();
    expect(db.deleteLegacyPracticeSession).not.toHaveBeenCalled();
  });
});

describe("guestOwnerExpired", () => {
  const base = { guest_session_id: null, guest_token_hash: null, created_at: "2026-11-16T11:00:00Z", guest_sessions: null };

  it("never expires a user's session", () => {
    expect(guestOwnerExpired(base, now)).toBe(false);
  });

  it("expires a guest session past its 24 hours or being purged", () => {
    const guest = (status: string, expiresAt: string) => ({ ...base, guest_session_id: "g1", guest_sessions: { status, expires_at: expiresAt } });
    expect(guestOwnerExpired(guest("ACTIVE", "2026-11-16T13:00:00Z"), now)).toBe(false);
    expect(guestOwnerExpired(guest("ACTIVE", "2026-11-16T12:00:00Z"), now)).toBe(true);
    expect(guestOwnerExpired(guest("PURGING", "2026-11-17T00:00:00Z"), now)).toBe(true);
    expect(guestOwnerExpired({ ...base, guest_session_id: "g1" }, now)).toBe(true);
  });

  it("expires a legacy per-session guest row a day after it was created", () => {
    expect(guestOwnerExpired({ ...base, guest_token_hash: "h", created_at: "2026-11-15T13:00:00Z" }, now)).toBe(false);
    expect(guestOwnerExpired({ ...base, guest_token_hash: "h", created_at: "2026-11-15T12:00:00Z" }, now)).toBe(true);
  });
});

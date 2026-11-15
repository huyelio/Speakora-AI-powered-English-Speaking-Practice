import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Guest data cleanup (NFR-06, the data-integrity rules after Bảng 61). Expired guest sessions are marked PURGING,
 * their answer audio is deleted from Storage, and only then are the rows deleted (practice sessions and their
 * children go on cascade). A Storage failure keeps the rows PURGING for the next pass, so no file is left without a
 * row pointing to it. Legacy guest sessions (per-session `guest_token_hash`, before 2026-11-16) are removed the same
 * way once they are 24 hours old.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

export type AudioObject = { bucket: string; path: string };

export interface GuestCleanupDatabase {
  /** Marks expired guest sessions PURGING and returns every PURGING id (oldest first, at most `limit`). */
  beginPurge(limit: number): Promise<string[]>;
  listGuestAudio(guestSessionId: string): Promise<AudioObject[]>;
  deleteGuestSession(guestSessionId: string): Promise<void>;
  listLegacyGuestPracticeSessions(createdBefore: string, limit: number): Promise<string[]>;
  listPracticeSessionAudio(practiceSessionId: string): Promise<AudioObject[]>;
  deleteLegacyPracticeSession(practiceSessionId: string): Promise<void>;
  removeAudio(bucket: string, paths: string[]): Promise<void>;
}

export type CleanupReport = { purged: number; legacy: number; failed: number };

async function removeAll(db: GuestCleanupDatabase, objects: AudioObject[]) {
  const byBucket = new Map<string, string[]>();
  for (const object of objects) byBucket.set(object.bucket, [...(byBucket.get(object.bucket) ?? []), object.path]);
  for (const [bucket, paths] of byBucket) await db.removeAudio(bucket, paths);
}

export async function runGuestCleanup(db: GuestCleanupDatabase, now = new Date(), limit = 20): Promise<CleanupReport> {
  const report: CleanupReport = { purged: 0, legacy: 0, failed: 0 };
  for (const guestSessionId of await db.beginPurge(limit)) {
    try {
      await removeAll(db, await db.listGuestAudio(guestSessionId));
      await db.deleteGuestSession(guestSessionId);
      report.purged += 1;
    } catch (error) {
      report.failed += 1;
      console.error(`[guest-cleanup] guest session ${guestSessionId} kept for retry`, error);
    }
  }
  const createdBefore = new Date(now.getTime() - DAY_MS).toISOString();
  for (const practiceSessionId of await db.listLegacyGuestPracticeSessions(createdBefore, limit)) {
    try {
      await removeAll(db, await db.listPracticeSessionAudio(practiceSessionId));
      await db.deleteLegacyPracticeSession(practiceSessionId);
      report.legacy += 1;
    } catch (error) {
      report.failed += 1;
      console.error(`[guest-cleanup] legacy guest session ${practiceSessionId} kept for retry`, error);
    }
  }
  return report;
}

type OwnerRow = {
  guest_session_id: string | null;
  guest_token_hash: string | null;
  created_at: string;
  guest_sessions: { status: string; expires_at: string } | { status: string; expires_at: string }[] | null;
};

/** True when a practice session belongs to a guest whose 24 hours have run out (or who is being purged). */
export function guestOwnerExpired(row: OwnerRow, now = new Date()): boolean {
  if (row.guest_session_id) {
    const guest = Array.isArray(row.guest_sessions) ? row.guest_sessions[0] : row.guest_sessions;
    return !guest || guest.status !== "ACTIVE" || Date.parse(guest.expires_at) <= now.getTime();
  }
  return row.guest_token_hash !== null && Date.parse(row.created_at) <= now.getTime() - DAY_MS;
}

export async function isGuestSessionExpired(db: SupabaseClient, practiceSessionId: string, now = new Date()): Promise<boolean> {
  const { data, error } = await db
    .from("practice_sessions")
    .select("guest_session_id,guest_token_hash,created_at,guest_sessions(status,expires_at)")
    .eq("id", practiceSessionId)
    .single();
  if (error) throw error;
  return guestOwnerExpired(data as OwnerRow, now);
}

type AudioRow = { storage_bucket: string; storage_path: string };
const audioOf = (rows: AudioRow[] | null) => (rows ?? []).map((row) => ({ bucket: row.storage_bucket, path: row.storage_path }));

export function supabaseGuestCleanupDatabase(db: SupabaseClient): GuestCleanupDatabase {
  const check = (error: { message?: string } | null) => { if (error) throw error; };
  return {
    async beginPurge(limit) {
      const { data, error } = await db.rpc("begin_guest_purge", { p_limit: limit });
      check(error);
      return ((data ?? []) as { guest_session_id: string }[]).map((row) => row.guest_session_id);
    },
    async listGuestAudio(guestSessionId) {
      const { data, error } = await db.from("user_answers")
        .select("storage_bucket,storage_path,session_questions!inner(practice_sessions!inner(guest_session_id))")
        .eq("session_questions.practice_sessions.guest_session_id", guestSessionId);
      check(error);
      return audioOf(data as AudioRow[] | null);
    },
    async deleteGuestSession(guestSessionId) {
      const { error } = await db.from("guest_sessions").delete().eq("id", guestSessionId).eq("status", "PURGING");
      check(error);
    },
    async listLegacyGuestPracticeSessions(createdBefore, limit) {
      const { data, error } = await db.from("practice_sessions").select("id")
        .not("guest_token_hash", "is", null).lt("created_at", createdBefore).order("created_at").limit(limit);
      check(error);
      return ((data ?? []) as { id: string }[]).map((row) => row.id);
    },
    async listPracticeSessionAudio(practiceSessionId) {
      const { data, error } = await db.from("user_answers")
        .select("storage_bucket,storage_path,session_questions!inner(session_id)")
        .eq("session_questions.session_id", practiceSessionId);
      check(error);
      return audioOf(data as AudioRow[] | null);
    },
    async deleteLegacyPracticeSession(practiceSessionId) {
      const { error } = await db.from("practice_sessions").delete().eq("id", practiceSessionId).not("guest_token_hash", "is", null);
      check(error);
    },
    async removeAudio(bucket, paths) {
      // Supabase removes up to 1000 objects per call; a guest session holds at most 3 × 5 answers.
      const { error } = await db.storage.from(bucket).remove(paths);
      check(error);
    },
  };
}

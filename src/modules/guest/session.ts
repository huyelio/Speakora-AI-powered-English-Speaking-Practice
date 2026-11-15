import "server-only";
import { getSupabaseAdminClient } from "../../lib/supabase/server";
import { createGuestCredentials, hashToken } from "./token";

/**
 * Guest sessions (Bảng 53): a guest session lasts 24 hours from creation and is then refused, even before cleanup
 * removes it. The cookie side lives in `./cookie.ts`.
 */

/** The ACTIVE, unexpired guest session the token belongs to, or null (unknown, expired or being purged). */
export async function findActiveGuestSession(token: string, now = new Date()): Promise<string | null> {
  if (!token) return null;
  const { data, error } = await getSupabaseAdminClient()
    .from("guest_sessions")
    .select("id,status,expires_at")
    .eq("token_hash", hashToken(token))
    .maybeSingle();
  if (error) throw new Error("Unable to load the guest session.");
  const row = data as { id: string; status: string; expires_at: string } | null;
  return row && row.status === "ACTIVE" && Date.parse(row.expires_at) > now.getTime() ? row.id : null;
}

/** A new 24-hour guest session. The caller sets `token` as the cookie; it is never stored. */
export async function createGuestSession(): Promise<{ id: string; token: string }> {
  const { token, hash } = createGuestCredentials();
  const { data, error } = await getSupabaseAdminClient().from("guest_sessions").insert({ token_hash: hash }).select("id").single();
  if (error || !data) throw new Error("Unable to create a guest session.");
  return { id: (data as { id: string }).id, token };
}

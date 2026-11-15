import { getRequestUser } from "../../lib/supabase/auth-server";
import { readGuestToken } from "../guest/cookie";
import { findActiveGuestSession } from "../guest/session";

export type SessionPrincipal =
  | { kind: "user"; userId: string }
  | { kind: "guest"; guestSessionId: string };

type SessionOwnerRecord = {
  user_id: string | null;
  guest_session_id: string | null;
};

/**
 * A guest owns a practice session through its guest session. Sessions from before 2026-11-16 (per-session
 * `guest_token_hash`, no guest session) match nobody and are removed by the guest cleanup.
 */
export function authorizeSessionRecord(
  session: SessionOwnerRecord,
  principal: SessionPrincipal,
): boolean {
  if (principal.kind === "user") {
    return session.user_id !== null && session.user_id === principal.userId;
  }
  return session.user_id === null
    && session.guest_session_id !== null
    && session.guest_session_id === principal.guestSessionId;
}

/**
 * A signed-in user always wins, so a leftover guest cookie never mixes guest results into the account (UC-09 3c).
 * Otherwise the guest cookie must point at an ACTIVE guest session that has not expired.
 */
export async function resolveSessionPrincipal(request: Request): Promise<SessionPrincipal | null> {
  const user = await getRequestUser();
  if (user) return { kind: "user", userId: user.id };
  const guestSessionId = await findActiveGuestSession(readGuestToken(request));
  return guestSessionId ? { kind: "guest", guestSessionId } : null;
}

import { isAuthApiError, isAuthSessionMissingError, type SupabaseClient, type User } from "@supabase/supabase-js";

/** A failed verification is not evidence that the learner has signed out. */
export async function getVerifiedUser(supabase: SupabaseClient): Promise<User | null> {
  const { data, error } = await supabase.auth.getUser();
  if (!error) return data.user;
  if (isAuthSessionMissingError(error)
    || (isAuthApiError(error) && [400, 401, 403].includes(error.status))) return null;
  throw new Error("Unable to verify the learner session. Please try again.", { cause: error });
}

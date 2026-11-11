import "server-only";

import { cache } from "react";
import { getSupabaseAdminClient } from "./server";

/**
 * Whether an admin locked this account (public.user_account_locks). Request-scoped, one primary-key read.
 * A failed lookup is logged and treated as not locked, so a database hiccup never signs every learner out.
 */
export const isAccountLocked = cache(async (userId: string): Promise<boolean> => {
  try {
    const { data, error } = await getSupabaseAdminClient().from("user_account_locks").select("user_id").eq("user_id", userId).maybeSingle();
    if (error) {
      console.error("Account lock lookup failed", error.message);
      return false;
    }
    return Boolean(data);
  } catch (error) {
    console.error("Account lock lookup failed", error instanceof Error ? error.message : error);
    return false;
  }
});

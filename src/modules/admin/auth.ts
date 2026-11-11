import "server-only";
import { cache } from "react";
import { getRequestUser } from "../../lib/supabase/auth-server";
import { getSupabaseAdminClient } from "../../lib/supabase/server";

export type AdminPrincipal = { userId: string };

/** RLS cannot protect admin data (the server uses the service role), so every admin entry point checks this. */
export async function hasAdminRole(userId: string): Promise<boolean> {
  const { data, error } = await getSupabaseAdminClient().from("user_roles").select("role").eq("user_id", userId).maybeSingle();
  if (error) throw new Error("Unable to read user role.");
  return data?.role === "ADMIN";
}

export type AdminCheck = { kind: "anonymous" } | { kind: "forbidden" } | { kind: "admin"; admin: AdminPrincipal };

export const checkAdmin = cache(async (): Promise<AdminCheck> => {
  const user = await getRequestUser();
  if (!user) return { kind: "anonymous" };
  return (await hasAdminRole(user.id)) ? { kind: "admin", admin: { userId: user.id } } : { kind: "forbidden" };
});

export async function getAdminPrincipal(): Promise<AdminPrincipal | null> {
  const check = await checkAdmin();
  return check.kind === "admin" ? check.admin : null;
}

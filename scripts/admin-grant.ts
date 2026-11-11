// Grants or revokes the ADMIN role by email: npm run admin:grant -- <email> [--revoke]
// Uses SECRET_KEY from .env. The change is written to admin_audit_logs with a null actor (the CLI).
import { createClient } from "@supabase/supabase-js";
import path from "node:path";
import { fileURLToPath } from "node:url";

export function parseArgs(argv: string[]): { email: string; revoke: boolean } | null {
  const email = argv.find((arg) => !arg.startsWith("--"))?.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return { email, revoke: argv.includes("--revoke") };
}

type ListUsers = (page: number, perPage: number) => Promise<{ users: { id: string; email?: string | null }[] }>;

/** Auth has no lookup by email, so page through users until one matches. */
export async function findUserIdByEmail(email: string, listUsers: ListUsers, perPage = 200): Promise<string | null> {
  for (let page = 1; ; page += 1) {
    const { users } = await listUsers(page, perPage);
    const match = users.find((user) => user.email?.toLowerCase() === email);
    if (match) return match.id;
    if (users.length < perPage) return null;
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args) {
    console.log("Usage: npm run admin:grant -- <email> [--revoke]");
    process.exitCode = 1;
    return;
  }
  const url = process.env.PROJECT_URL?.trim();
  const secretKey = process.env.SECRET_KEY?.trim();
  if (!url || !secretKey) throw new Error("PROJECT_URL and SECRET_KEY are required in .env.");
  const db = createClient(url, secretKey, { auth: { autoRefreshToken: false, persistSession: false } });

  const userId = await findUserIdByEmail(args.email, async (page, perPage) => {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage });
    if (error) throw new Error(`auth.listUsers: ${error.message}`);
    return data;
  });
  if (!userId) throw new Error(`No account uses ${args.email}. Sign up first, then run this again.`);

  const { data: existing, error: readError } = await db.from("user_roles").select("role").eq("user_id", userId).maybeSingle();
  if (readError) throw new Error(`user_roles: ${readError.message}`);

  if (args.revoke) {
    if (!existing) return console.log(`${args.email} is not an admin.`);
    const { error } = await db.from("user_roles").delete().eq("user_id", userId);
    if (error) throw new Error(`user_roles: ${error.message}`);
  } else {
    if (existing) return console.log(`${args.email} is already an admin.`);
    const { error } = await db.from("user_roles").insert({ user_id: userId, role: "ADMIN" });
    if (error) throw new Error(`user_roles: ${error.message}`);
  }

  const { error: auditError } = await db.rpc("write_admin_audit", {
    p_actor: null,
    p_action: args.revoke ? "ROLE_REVOKE" : "ROLE_GRANT",
    p_entity_type: "user",
    p_entity_id: userId,
    p_before: existing ? { role: existing.role } : null,
    p_after: args.revoke ? null : { role: "ADMIN" },
    p_metadata: { via: "cli" },
  });
  if (auditError) throw new Error(`audit: ${auditError.message}`);
  console.log(`${args.revoke ? "Revoked" : "Granted"} ADMIN for ${args.email}.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}

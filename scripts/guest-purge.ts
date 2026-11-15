// Runs one guest cleanup pass, the same one the worker runs every 10 minutes: npm run guest:purge
// Expired guest sessions are marked PURGING, their audio deleted, then their rows; legacy per-session guest rows
// older than 24 hours go the same way. Safe to repeat: a failed Storage delete leaves the rows for the next run.
import { createClient } from "@supabase/supabase-js";
import { runGuestCleanup, supabaseGuestCleanupDatabase } from "../src/worker/guest-cleanup";

async function main() {
  const url = process.env.PROJECT_URL?.trim();
  const secretKey = process.env.SECRET_KEY?.trim();
  if (!url || !secretKey) throw new Error("PROJECT_URL and SECRET_KEY are required in .env.");
  const db = createClient(url, secretKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const report = await runGuestCleanup(supabaseGuestCleanupDatabase(db), new Date(), 200);
  console.log(`Guest cleanup: ${report.purged} guest session(s) purged, ${report.legacy} legacy guest session(s) removed, ${report.failed} kept for retry.`);
  if (report.failed) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

// Turns the sets of an imported `ielts:generate` CSV into DRAFT IELTS test sets:
//   npm run ielts:draft-sets -- <generated csv> [--dry-run]
// Run it after `npm run questions:import -- <csv>`. Each IELTS_Gnnn set becomes test set IELTS_Gnnn with its Part 1
// clusters and its Part 2+3 cluster, saved through the audited admin RPC with a null actor (the CLI). Sets that already
// exist are skipped. An admin reads each draft at /admin/ielts-sets and publishes it, which activates its questions.
import { createClient } from "@supabase/supabase-js";
import { readFile } from "node:fs/promises";
import { parseCsv } from "../../src/modules/questions/csv";
import { setPlansFromRows } from "../../src/modules/questions/ielts-generate";

async function main() {
  const file = process.argv.slice(2).find((arg) => !arg.startsWith("--"));
  const dryRun = process.argv.includes("--dry-run") || process.env.npm_config_dry_run === "true";
  const url = process.env.PROJECT_URL?.trim();
  const secretKey = process.env.SECRET_KEY?.trim();
  if (!file) throw new Error("Usage: npm run ielts:draft-sets -- <generated csv> [--dry-run]");
  if (!url || !secretKey) throw new Error("PROJECT_URL and SECRET_KEY are required in .env.");
  const db = createClient(url, secretKey, { auth: { autoRefreshToken: false, persistSession: false } });

  const plans = setPlansFromRows(parseCsv(await readFile(file, "utf8")));
  const groupCodes = plans.flatMap((plan) => [...plan.part1GroupCodes, plan.part23GroupCode]);
  const [groups, sets] = await Promise.all([
    db.from("question_groups").select("id,code").in("code", groupCodes),
    db.from("ielts_test_sets").select("code").in("code", plans.map((plan) => plan.code)),
  ]);
  if (groups.error || sets.error) throw new Error(`load: ${(groups.error ?? sets.error)!.message}`);
  const groupIds = new Map((groups.data ?? []).map((group) => [group.code as string, group.id as string]));
  const existingSets = new Set((sets.data ?? []).map((set) => set.code as string));

  let created = 0;
  for (const plan of plans) {
    if (existingSets.has(plan.code)) { console.log(`${plan.code}: already exists, skipped`); continue; }
    const missing = [...plan.part1GroupCodes, plan.part23GroupCode].filter((code) => !groupIds.has(code));
    if (missing.length) { console.warn(`${plan.code}: clusters not imported yet (${missing.join(", ")}), skipped`); continue; }
    const fields = {
      code: plan.code, title: plan.title, status: "DRAFT",
      part1: plan.part1GroupCodes.map((code) => ({ group_id: groupIds.get(code) })),
      part23: { group_id: groupIds.get(plan.part23GroupCode) },
    };
    if (dryRun) { console.log(`[dry-run] ${plan.code}: ${plan.title}`); continue; }
    const { error } = await db.rpc("admin_save_ielts_test_set", { p_actor: null, p_set_id: null, p_expected_version: null, p_fields: fields });
    if (error) { console.warn(`${plan.code}: ${error.message}`); continue; }
    console.log(`${plan.code}: ${plan.title} (DRAFT)`);
    created += 1;
  }
  console.log(`${created} draft set(s) created. Review and publish them at /admin/ielts-sets.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

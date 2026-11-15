// Loads the grammar library sample lessons: npm run grammar:seed [-- --publish]
// Each lesson is checked with the admin form rules, then saved through the audited RPC with a null actor (the CLI).
// Existing slugs are never overwritten; with --publish an existing DRAFT is published. The roadmap needs its six
// a1-* lessons PUBLISHED, so run this with --publish before deploying the 2026-11-15 catalog.
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { AdminError } from "../../src/modules/admin/errors";
import { readCreateGrammar, toGrammarRpcFields } from "../../src/modules/admin/grammar/input";

type SeedLesson = Record<string, unknown> & { slug: string; topicSlug?: string };

async function main() {
  const url = process.env.PROJECT_URL?.trim();
  const secretKey = process.env.SECRET_KEY?.trim();
  if (!url || !secretKey) throw new Error("PROJECT_URL and SECRET_KEY are required in .env.");
  // PowerShell drops the `--` in `npm run grammar:seed -- --publish`, so npm keeps the flag as npm_config_publish.
  const publish = process.argv.includes("--publish") || process.env.npm_config_publish === "true";
  const db = createClient(url, secretKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const lessons = JSON.parse(readFileSync(new URL("./seed.json", import.meta.url), "utf8")) as SeedLesson[];

  const topicSlugs = [...new Set(lessons.flatMap((lesson) => (lesson.topicSlug ? [lesson.topicSlug] : [])))];
  const { data: topics, error: topicError } = await db.from("topics").select("id,slug,practice_modes!inner(code)")
    .in("slug", topicSlugs).eq("practice_modes.code", "GENERAL");
  if (topicError) throw new Error(`topics: ${topicError.message}`);
  const topicIds = new Map((topics ?? []).map((topic: { id: string; slug: string }) => [topic.slug, topic.id]));

  const { data: existing, error: existingError } = await db.from("grammar_items").select("id,slug,status").in("slug", lessons.map((lesson) => lesson.slug));
  if (existingError) throw new Error(`grammar_items: ${existingError.message}`);
  const bySlug = new Map((existing ?? []).map((row: { id: string; slug: string; status: string }) => [row.slug, row]));

  let created = 0;
  let published = 0;
  let skipped = 0;
  for (const lesson of lessons) {
    const current = bySlug.get(lesson.slug);
    if (current) {
      if (publish && current.status === "DRAFT") {
        const { error } = await db.rpc("admin_set_grammar_status", { p_actor: null, p_item_id: current.id, p_status: "PUBLISHED" });
        if (error) throw new Error(`${lesson.slug}: ${error.message}`);
        published += 1;
      } else {
        skipped += 1;
      }
      continue;
    }
    let input;
    try {
      const { topicSlug, ...body } = lesson;
      input = readCreateGrammar({ ...body, topicId: topicSlug ? topicIds.get(topicSlug) ?? null : null, status: publish ? "PUBLISHED" : "DRAFT" });
    } catch (error) {
      const fields = error instanceof AdminError ? JSON.stringify((error.details as { fields?: unknown })?.fields) : String(error);
      throw new Error(`${lesson.slug} is invalid: ${fields}`);
    }
    const { error } = await db.rpc("admin_save_grammar_item", { p_actor: null, p_item_id: null, p_expected_version: null, p_fields: toGrammarRpcFields(input) });
    if (error) throw new Error(`${lesson.slug}: ${error.message}`);
    created += 1;
  }
  console.log(`Grammar seed: ${created} created${publish ? " (published)" : " (draft)"}, ${published} published, ${skipped} unchanged.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

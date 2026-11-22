// Fills the grammar library for roadmap levels above A1 with AI-written lessons:
//   npm run grammar:generate [-- --levels A2,B1,B2] [--topics travel,work] [--limit 5] [--dry-run]
// For each active GENERAL topic and level without a lesson, it asks OpenAI for one lesson, checks it with the admin form
// rules and saves it PUBLISHED through the audited RPC with a null actor (the CLI), tagged "ai-generated". No manual
// review (decision 2026-11-21); admins can still edit or hide a lesson at /admin/grammar. Existing pairs are skipped,
// so running it again only fills what is still missing. Uses PROJECT_URL, SECRET_KEY and OPENAI_API_KEY from .env.
import { createClient } from "@supabase/supabase-js";
import { AdminError } from "../../src/modules/admin/errors";
import { readCreateGrammar, toGrammarRpcFields } from "../../src/modules/admin/grammar/input";
import { grammarGenerationInput, grammarGenerationInstructions, grammarLessonJsonSchema, lessonBody } from "../../src/modules/grammar/generate";
import { cefrLevels, type CefrLevel } from "../../src/modules/profile/types";

function option(name: string): string | null {
  const index = process.argv.indexOf(`--${name}`);
  if (index >= 0) return process.argv[index + 1] ?? null;
  // PowerShell drops the `--` in `npm run x -- --flag`, so npm keeps the flag as npm_config_<name>.
  return process.env[`npm_config_${name.replace(/-/g, "_")}`] ?? null;
}

async function generate(input: string, retryNote: string | null): Promise<unknown> {
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.OPENAI_GRAMMAR_MODEL || process.env.OPENAI_ASSESSMENT_MODEL || "gpt-5.4-mini",
      instructions: grammarGenerationInstructions,
      input: retryNote ? `${input}\nThe previous draft was rejected: ${retryNote}. Fix these fields.` : input,
      text: { format: { type: "json_schema", name: "grammar_lesson", strict: true, schema: grammarLessonJsonSchema } },
    }),
  });
  if (!response.ok) throw new Error(`OpenAI ${response.status}: ${(await response.text()).slice(0, 300)}`);
  const body = (await response.json()) as { output_text?: string; output?: { content?: { type: string; text?: string }[] }[] };
  const text = body.output_text ?? body.output?.flatMap((entry) => entry.content ?? []).find((entry) => entry.type === "output_text")?.text;
  if (!text) throw new Error("OpenAI returned no lesson.");
  return JSON.parse(text);
}

async function main() {
  const url = process.env.PROJECT_URL?.trim();
  const secretKey = process.env.SECRET_KEY?.trim();
  if (!url || !secretKey || !process.env.OPENAI_API_KEY) throw new Error("PROJECT_URL, SECRET_KEY and OPENAI_API_KEY are required in .env.");
  const levels = (option("levels") ?? "A2,B1,B2").split(",").map((level) => level.trim().toUpperCase()) as CefrLevel[];
  if (levels.some((level) => !cefrLevels.includes(level))) throw new Error(`Unknown level in ${levels.join(",")}.`);
  const onlyTopics = option("topics")?.split(",").map((slug) => slug.trim()).filter(Boolean) ?? null;
  const limit = Number(option("limit") ?? Infinity);
  const dryRun = process.argv.includes("--dry-run") || process.env.npm_config_dry_run === "true";
  const db = createClient(url, secretKey, { auth: { autoRefreshToken: false, persistSession: false } });

  const [{ data: topics, error: topicError }, { data: items, error: itemError }] = await Promise.all([
    db.from("topics").select("id,slug,name,practice_modes!inner(code)").eq("practice_modes.code", "GENERAL").eq("is_active", true).order("slug"),
    db.from("grammar_items").select("slug,title,topic_id,cefr_level,status"),
  ]);
  if (topicError || itemError) throw new Error(`load: ${(topicError ?? itemError)!.message}`);
  const existing = (items ?? []) as { slug: string; title: string; topic_id: string | null; cefr_level: CefrLevel; status: string }[];
  const slugs = new Set(existing.map((item) => item.slug));

  let created = 0;
  let skipped = 0;
  const failures: string[] = [];
  for (const level of levels) {
    const covered = existing.filter((item) => item.cefr_level === level && item.status !== "ARCHIVED").map((item) => item.title);
    for (const topic of (topics ?? []) as { id: string; slug: string; name: string }[]) {
      if (onlyTopics && !onlyTopics.includes(topic.slug)) continue;
      if (existing.some((item) => item.topic_id === topic.id && item.cefr_level === level && item.status !== "ARCHIVED")) { skipped += 1; continue; }
      if (created >= limit) break;
      const input = grammarGenerationInput({ level, topicName: topic.name, coveredPoints: covered });
      let note: string | null = null;
      let saved = false;
      for (let attempt = 0; attempt < 2 && !saved; attempt += 1) {
        try {
          const body = lessonBody(await generate(input, note), { level, topicSlug: topic.slug, topicId: topic.id });
          let slug = body.slug;
          for (let suffix = 2; slugs.has(slug); suffix += 1) slug = `${body.slug.slice(0, 57)}-${suffix}`;
          const lesson = readCreateGrammar({ ...body, slug });
          if (dryRun) {
            console.log(`[dry-run] ${level} ${topic.slug}: ${lesson.slug} — ${lesson.title}`);
          } else {
            const { error } = await db.rpc("admin_save_grammar_item", { p_actor: null, p_item_id: null, p_expected_version: null, p_fields: toGrammarRpcFields(lesson) });
            if (error) throw new Error(error.message);
            console.log(`${level} ${topic.slug}: ${lesson.slug} — ${lesson.title}`);
          }
          slugs.add(lesson.slug);
          covered.push(lesson.title);
          created += 1;
          saved = true;
        } catch (error) {
          note = error instanceof AdminError ? JSON.stringify((error.details as { fields?: unknown })?.fields) : String(error);
          if (attempt === 1) failures.push(`${level} ${topic.slug}: ${note}`);
        }
      }
    }
  }
  console.log(`Grammar generate: ${created} ${dryRun ? "drafted (dry run, nothing saved)" : "created (published)"}, ${skipped} pairs already had a lesson, ${failures.length} failed.`);
  for (const failure of failures) console.warn(`  failed ${failure}`);
  if (failures.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

// Vocabulary JSONL import: npm run vocabulary:import -- [--input <file>] [--dry-run]
// Validation lives in src/modules/vocabulary/import-rows.ts, shared with the admin import preview.
// Unlike the admin import, this CLI upserts: a row without status re-activates a hidden word.
import { createClient } from "@supabase/supabase-js";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validateJsonl } from "../../src/modules/vocabulary/import-rows";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export function parseArgs(argv: string[]) {
  const args = { input: path.join(root, "raw_data/vocabulary/mapped-accepted.jsonl"), dryRun: false };
  const rest = [...argv];
  while (rest.length) {
    const token = rest.shift();
    if (token === "--input") args.input = path.resolve(rest.shift() ?? "");
    else if (token === "--dry-run") args.dryRun = true;
  }
  return args;
}

function requireEnv(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required for vocabulary:import`);
  return value;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const supabase = createClient(requireEnv("PROJECT_URL"), requireEnv("SECRET_KEY"), {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const text = await readFile(args.input, "utf8");
  if (!text.trim()) throw new Error(`No rows in ${args.input}`);

  const { data: mode, error: modeError } = await supabase
    .from("practice_modes")
    .select("id")
    .eq("code", "GENERAL")
    .eq("is_active", true)
    .maybeSingle();
  if (modeError) throw modeError;
  if (!mode) throw new Error("General practice mode is unavailable");

  const { data: topics, error: topicError } = await supabase
    .from("topics")
    .select("id, slug, name, is_active, mode_id")
    .eq("mode_id", mode.id);
  if (topicError) throw topicError;

  const { records, errors } = validateJsonl(text, topics ?? [], mode.id);
  if (errors.length) {
    console.error(`Validation failed for ${errors.length} line(s):`);
    for (const error of errors) console.error(`- line ${error.line} (${error.word ?? error.key ?? "?"}): ${error.errors.join("; ")}`);
    process.exit(1);
  }

  const counts = new Map<string, number>();
  for (const record of records) counts.set(record.topicId, (counts.get(record.topicId) ?? 0) + 1);
  const topicById = new Map((topics ?? []).map((topic) => [topic.id, topic]));
  console.log(`Validated ${records.length} vocabulary items.`);
  for (const [topicId, count] of counts) console.log(`  ${topicById.get(topicId)?.slug ?? topicId}: ${count}`);

  if (args.dryRun) {
    console.log("Dry run only; no rows imported.");
    return;
  }

  const payload = records.map((record) => ({
    topic_id: record.topicId,
    word: record.word,
    meaning_vi: record.meaningVi,
    definition_en: record.definitionEn,
    example_sentence: record.exampleSentence,
    pronunciation_ipa: record.pronunciationIpa,
    level: record.level,
    // Left out when absent so a re-import never clears existing labels.
    ...(record.cefrLevel ? { cefr_level: record.cefrLevel } : {}),
    status: record.status || "ACTIVE",
    source: record.source,
    source_ref: record.sourceRef,
    updated_at: new Date().toISOString(),
  }));

  for (let i = 0; i < payload.length; i += 50) {
    const { error } = await supabase.from("vocabulary_items").upsert(payload.slice(i, i + 50), { onConflict: "source,source_ref" });
    if (error) throw error;
  }
  console.log(`Imported ${payload.length} vocabulary items.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}

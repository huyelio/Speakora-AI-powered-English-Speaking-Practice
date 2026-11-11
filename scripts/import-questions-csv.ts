// Question-bank CSV import: npm run questions:import -- <file-or-folder> [--dry-run]
// Validation lives in src/modules/questions/csv.ts, shared with the admin import preview.
// Unlike the admin import, this CLI upserts: it re-activates and renames topics and overwrites
// existing questions (status included). Prefer /admin/questions/import for edits to live content.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { coverageMessage, validateCsvBatch, type QuestionCsvRecord } from "../src/modules/questions/csv";

type Row = Record<string, any>;

const modeDefinitions = [
  { code: "IELTS", name: "IELTS Speaking", description: "Practice for IELTS Speaking Parts 1-3.", is_active: true },
  { code: "TOEIC", name: "TOEIC Speaking", description: "Workplace-focused speaking practice.", is_active: true },
  { code: "GENERAL", name: "General English", description: "Everyday English speaking practice.", is_active: true },
];

const typeDefinitions: [string, string, string, number, number, number][] = [
  ["IELTS", "IELTS_PART_1", "IELTS Part 1", 0, 30, 2],
  ["IELTS", "IELTS_PART_2_CUE_CARD", "IELTS Part 2 Cue Card", 60, 120, 2],
  ["IELTS", "IELTS_PART_3", "IELTS Part 3", 0, 60, 2],
  ["TOEIC", "TOEIC_RESPOND_QUESTIONS", "Respond to Questions", 3, 30, 2],
  ["TOEIC", "TOEIC_EXPRESS_OPINION", "Express an Opinion", 45, 60, 2],
  ["GENERAL", "GENERAL_OPEN_TOPIC", "Open Topic", 15, 60, 3],
  ["GENERAL", "GENERAL_SITUATIONAL", "Situational Response", 15, 60, 3],
  ["GENERAL", "GENERAL_ROLE_PLAY", "Role-play", 15, 60, 3],
];

function usage() {
  console.log("Usage: npm run questions:import -- <file-or-folder> [--dry-run]");
  console.log("Example: npm run questions:import -- raw_data");
}

async function collectCsvFiles(target: string) {
  const resolved = path.resolve(target);
  const info = await stat(resolved);
  if (info.isFile()) {
    if (path.extname(resolved).toLowerCase() !== ".csv") throw new Error(`${target} is not a CSV file.`);
    return [resolved];
  }
  if (!info.isDirectory()) throw new Error(`${target} is not a file or folder.`);
  const entries = await readdir(resolved, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && path.extname(entry.name).toLowerCase() === ".csv")
    .map((entry) => path.join(resolved, entry.name))
    .sort();
}

export async function readInput(target: string): Promise<QuestionCsvRecord[]> {
  const files = await collectCsvFiles(target);
  if (!files.length) throw new Error(`No .csv files found in ${target}.`);
  const batch = validateCsvBatch(await Promise.all(files.map(async (file) => ({
    name: path.relative(process.cwd(), file),
    text: await readFile(file, "utf8"),
  }))));

  const problems = [
    ...batch.rowErrors.map((error) => `${error.file}:${error.row}: ${error.errors.join("; ")}`),
    ...batch.batchErrors,
    ...batch.thinGeneralTopics.map((topic) => coverageMessage(topic)),
  ];
  if (problems.length) throw new Error(`${problems.length} problem(s) found:\n${problems.join("\n")}`);
  return batch.records;
}

function getSupabaseClient() {
  const url = process.env.PROJECT_URL?.trim();
  const secretKey = process.env.SECRET_KEY?.trim();
  if (!url || !secretKey) throw new Error("PROJECT_URL and SECRET_KEY are required in .env.");
  return createClient(url, secretKey, { auth: { autoRefreshToken: false, persistSession: false } });
}

async function upsert(supabase: SupabaseClient, table: string, rows: Row[], onConflict: string): Promise<Row[]> {
  if (!rows.length) return [];
  const { data, error } = await supabase.from(table).upsert(rows, { onConflict }).select();
  if (error) throw new Error(`${table}: ${error.message}`);
  return data;
}

async function ensureReferenceData(supabase: SupabaseClient, records: QuestionCsvRecord[]) {
  const modeRows = await upsert(supabase, "practice_modes", modeDefinitions, "code");
  const modeByCode = new Map(modeRows.map((row) => [row.code as string, row]));

  const typeRows = await upsert(
    supabase,
    "question_types",
    typeDefinitions.map(([mode, code, name, prep, answer, replay], index) => ({
      mode_id: modeByCode.get(mode)!.id,
      code,
      name,
      default_prep_seconds: prep,
      default_answer_seconds: answer,
      default_replay_limit: replay,
      requires_stimulus: false,
      required_asset_types: [],
      config: {},
      sort_order: index + 1,
      is_active: true,
    })),
    "mode_id,code",
  );
  const typeByKey = new Map(typeRows.map((row) => [`${row.mode_id}:${row.code}`, row]));

  const unknown = records.flatMap((record) => {
    const mode = modeByCode.get(record.mode);
    if (!mode) return [`${record.file}:${record.row}: unknown mode ${record.mode}`];
    return typeByKey.has(`${mode.id}:${record.type}`) ? [] : [`${record.file}:${record.row}: unknown type ${record.type} for mode ${record.mode}`];
  });
  if (unknown.length) throw new Error(unknown.join("\n"));

  const topicByImportKey = new Map<string, Row>();
  for (const record of records) {
    const modeId = modeByCode.get(record.mode)!.id;
    const key = `${modeId}:${record.topic}`;
    if (!topicByImportKey.has(key)) {
      topicByImportKey.set(key, { mode_id: modeId, slug: record.topic, name: record.topicName, is_active: true });
    }
  }

  const topicRows = await upsert(supabase, "topics", [...topicByImportKey.values()], "mode_id,slug");
  const topicByKey = new Map(topicRows.map((row) => [`${row.mode_id}:${row.slug}`, row]));
  return { modeByCode, typeByKey, topicByKey };
}

async function importQuestions(records: QuestionCsvRecord[], dryRun: boolean) {
  if (!records.length) {
    console.log("No rows to import.");
    return;
  }

  const byMode = records.reduce<Record<string, number>>((acc, record) => {
    acc[record.mode] = (acc[record.mode] ?? 0) + 1;
    return acc;
  }, {});

  console.log(`Validated ${records.length} row(s): ${Object.entries(byMode).map(([mode, count]) => `${mode}=${count}`).join(", ")}.`);
  if (dryRun) {
    console.log("Dry run complete. No database changes were made.");
    return;
  }

  const supabase = getSupabaseClient();
  const { modeByCode, typeByKey, topicByKey } = await ensureReferenceData(supabase, records);

  const uniqueGroups = new Map<string, Row>();
  for (const record of records.filter((item) => item.groupCode || item.context)) {
    const modeId = modeByCode.get(record.mode)!.id;
    const topic = topicByKey.get(`${modeId}:${record.topic}`)!;
    const code = record.groupCode || `${record.code}_GROUP`;
    if (!uniqueGroups.has(code)) {
      uniqueGroups.set(code, {
        mode_id: modeId,
        topic_id: topic.id,
        code,
        group_type: record.groupType,
        title: record.groupTitle || record.prompt,
        shared_context: record.context,
        difficulty_level: record.difficulty,
        status: record.status === "ARCHIVED" ? "ARCHIVED" : "ACTIVE",
        metadata: { imported: true, source_name: record.sourceName, source_url: record.sourceUrl, license: record.license },
      });
    }
  }

  const groupRows = await upsert(supabase, "question_groups", [...uniqueGroups.values()], "code");
  const groupByCode = new Map(groupRows.map((row) => [row.code as string, row]));

  const questionRows = await upsert(
    supabase,
    "questions",
    records.map((record) => {
      const modeId = modeByCode.get(record.mode)!.id;
      const type = typeByKey.get(`${modeId}:${record.type}`)!;
      const topic = topicByKey.get(`${modeId}:${record.topic}`)!;
      const group = record.groupCode ? groupByCode.get(record.groupCode) : record.context ? groupByCode.get(`${record.code}_GROUP`) : null;
      return {
        mode_id: modeId,
        question_type_id: type.id,
        group_id: group?.id ?? null,
        topic_id: topic.id,
        code: record.code,
        sequence_in_group: record.sequence,
        prompt_text: record.prompt,
        instruction_text: record.instruction,
        prep_seconds: record.prepSeconds,
        answer_seconds: record.answerSeconds,
        replay_limit: record.replayLimit,
        difficulty_level: record.difficulty,
        status: record.status,
        version: 1,
        config: {
          imported: true,
          source_file: record.file,
          source_row: record.row,
          source_name: record.sourceName,
          source_url: record.sourceUrl,
          license: record.license,
        },
      };
    }),
    "code",
  );
  const questionByCode = new Map(questionRows.map((row) => [row.code as string, row]));

  const questionIds = questionRows.map((row) => row.id);
  if (questionIds.length) {
    const { error } = await supabase.from("question_prompt_items").delete().in("question_id", questionIds);
    if (error) throw new Error(`question_prompt_items cleanup: ${error.message}`);
  }

  const promptItems = records.flatMap((record) => record.bullets.map((content, index) => ({
    question_id: questionByCode.get(record.code)!.id,
    item_type: record.itemType,
    content,
    sequence_no: index + 1,
    is_required: true,
  })));

  if (promptItems.length) {
    const { error } = await supabase.from("question_prompt_items").insert(promptItems);
    if (error) throw new Error(`question_prompt_items: ${error.message}`);
  }

  console.log(`Import complete: ${questionRows.length} question(s), ${promptItems.length} prompt item(s), ${groupRows.length} group(s).`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run") || args.includes("--check");
  const target = args.find((arg) => !arg.startsWith("--"));

  if (!target) {
    usage();
    process.exitCode = 1;
  } else {
    readInput(target)
      .then((records) => importQuestions(records, dryRun))
      .catch((error) => {
        console.error(error instanceof Error ? error.message : error);
        process.exitCode = 1;
      });
  }
}

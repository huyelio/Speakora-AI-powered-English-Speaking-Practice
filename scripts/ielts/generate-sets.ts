// Drafts whole IELTS test sets with OpenAI for admins to review:
//   npm run ielts:generate [-- --count 10] [--topics "music,city parks"] [--dry-run]
// Each set is two new Part 1 topic clusters (5 questions each) and one Part 2+3 cluster (a cue card and 2 x 5 Part 3
// questions), generated with structured output and the five sets in raw_data/IELTS Test.csv as examples, checked by
// validateIeltsSet and against existing questions (CSV files, earlier output and, when PROJECT_URL/SECRET_KEY are set,
// the database). The result is a CSV in the question-bank format with status DRAFT and source AI_GENERATED, plus a
// .meta.json with the model, prompt and rejected drafts (for the thesis). Next steps:
//   npm run questions:import -- <csv>     (or /admin/questions/import)
//   npm run ielts:draft-sets -- <csv>     DRAFT test sets to read and publish at /admin/ielts-sets
import { createClient } from "@supabase/supabase-js";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseCsv, validateCsvBatch, type RawCsvRow } from "../../src/modules/questions/csv";
import {
  duplicateReason,
  exampleSetsFromCsv,
  ieltsGenerationInput,
  ieltsGenerationInstructions,
  ieltsSetJsonSchema,
  nextGroupNumber,
  normalize,
  setCsvRows,
  toCsv,
  validateIeltsSet,
} from "../../src/modules/questions/ielts-generate";

const BANK_CSV = resolve("raw_data/IELTS Test.csv");
const OUTPUT_DIR = resolve("raw_data/ielts-generated");

function option(name: string): string | null {
  const index = process.argv.indexOf(`--${name}`);
  if (index >= 0) return process.argv[index + 1] ?? null;
  // PowerShell drops the `--` in `npm run x -- --flag`, so npm keeps the flag as npm_config_<name>.
  return process.env[`npm_config_${name.replace(/-/g, "_")}`] ?? null;
}

async function generate(model: string, input: string, retryNote: string | null): Promise<unknown> {
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      instructions: ieltsGenerationInstructions,
      input: retryNote ? `${input}\n\nThe previous draft was rejected: ${retryNote}. Write a new set that fixes this.` : input,
      text: { format: { type: "json_schema", name: "ielts_test_set", strict: true, schema: ieltsSetJsonSchema } },
    }),
  });
  if (!response.ok) throw new Error(`OpenAI ${response.status}: ${(await response.text()).slice(0, 300)}`);
  const body = (await response.json()) as { output_text?: string; output?: { content?: { type: string; text?: string }[] }[] };
  const text = body.output_text ?? body.output?.flatMap((entry) => entry.content ?? []).find((entry) => entry.type === "output_text")?.text;
  if (!text) throw new Error("OpenAI returned no set.");
  return JSON.parse(text);
}

type Item = { code: string; type: string; prompt: string; topic: string };

/** Questions and codes already in the CSVs, earlier output files and (optionally) the database. */
async function loadExisting() {
  const files = [BANK_CSV];
  for (const name of await readdir(OUTPUT_DIR).catch(() => [] as string[])) if (name.endsWith(".csv")) files.push(join(OUTPUT_DIR, name));
  const rows: RawCsvRow[] = [];
  for (const file of files) rows.push(...parseCsv(await readFile(file, "utf8")));
  const items: Item[] = rows.map((row) => ({ code: String(row.code), type: String(row.type), prompt: String(row.prompt), topic: String(row.topic) }));

  const url = process.env.PROJECT_URL?.trim();
  const secretKey = process.env.SECRET_KEY?.trim();
  if (url && secretKey) {
    const db = createClient(url, secretKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data, error } = await db.from("questions").select("code,prompt_text,topics(slug),question_types!inner(code)")
      .in("question_types.code", ["IELTS_PART_1", "IELTS_PART_2_CUE_CARD", "IELTS_PART_3"]);
    if (error) throw new Error(`load questions: ${error.message}`);
    const one = <T>(value: T | T[] | null) => (Array.isArray(value) ? value[0] : value);
    for (const row of (data ?? []) as { code: string; prompt_text: string; topics: { slug: string } | { slug: string }[] | null; question_types: { code: string } | { code: string }[] }[]) {
      items.push({ code: row.code, type: one(row.question_types)?.code ?? "", prompt: row.prompt_text, topic: one(row.topics)?.slug ?? "" });
    }
  } else {
    console.warn("PROJECT_URL/SECRET_KEY not set: duplicate checks use the CSV files only.");
  }
  return {
    bankRows: parseCsv(await readFile(BANK_CSV, "utf8")),
    codes: items.map((item) => item.code),
    cueCards: [...new Set(items.filter((item) => item.type === "IELTS_PART_2_CUE_CARD").map((item) => item.prompt))],
    part1Topics: [...new Set(items.filter((item) => item.type === "IELTS_PART_1").map((item) => item.topic).filter(Boolean))],
    questions: new Set(items.filter((item) => item.type !== "IELTS_PART_2_CUE_CARD").map((item) => normalize(item.prompt))),
  };
}

async function main() {
  if (!process.env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is required in .env.");
  const count = Number(option("count") ?? 5);
  if (!Number.isInteger(count) || count < 1 || count > 50) throw new Error("--count must be between 1 and 50.");
  const topics = option("topics")?.split(",").map((topic) => topic.trim()).filter(Boolean) ?? [];
  const dryRun = process.argv.includes("--dry-run") || process.env.npm_config_dry_run === "true";
  const model = process.env.OPENAI_IELTS_MODEL || process.env.OPENAI_ASSESSMENT_MODEL || "gpt-5.4-mini";

  const existing = await loadExisting();
  const examples = exampleSetsFromCsv(existing.bankRows);
  let setNumber = nextGroupNumber(existing.codes);
  const rows: ReturnType<typeof setCsvRows> = [];
  const meta = {
    generatedAt: new Date().toISOString(),
    model,
    instructions: ieltsGenerationInstructions,
    schema: ieltsSetJsonSchema,
    exampleSets: examples.map((example) => example.setCode),
    sets: [] as { code: string; input: string; attempts: number }[],
    rejected: [] as { input: string; draft: unknown; reason: string }[],
  };

  for (let index = 0; index < count; index += 1) {
    const input = ieltsGenerationInput({ examples, usedCueCards: existing.cueCards, usedPart1Topics: existing.part1Topics, topicHint: topics[index] ?? null });
    let note: string | null = null;
    let done = false;
    for (let attempt = 1; attempt <= 2 && !done; attempt += 1) {
      let raw: unknown = null;
      try {
        raw = await generate(model, input, note);
        const draft = validateIeltsSet(raw);
        const duplicate = duplicateReason(draft, existing);
        if (duplicate) throw new Error(duplicate);
        const setRows = setCsvRows(draft, setNumber);
        rows.push(...setRows);
        const code = `IELTS_G${String(setNumber).padStart(3, "0")}`;
        meta.sets.push({ code, input, attempts: attempt });
        existing.cueCards.push(draft.cueCard.prompt);
        existing.part1Topics.push(...draft.part1.map((entry) => entry.topic));
        for (const question of [...draft.part1, ...draft.part3].flatMap((entry) => entry.questions)) existing.questions.add(normalize(question));
        console.log(`${code}: ${draft.part1.map((entry) => entry.topic).join(", ")} | ${draft.cueCard.prompt}`);
        setNumber += 1;
        done = true;
      } catch (error) {
        note = error instanceof Error ? error.message : String(error);
        meta.rejected.push({ input, draft: raw, reason: note });
        console.warn(`Set ${index + 1}, attempt ${attempt} rejected: ${note}`);
      }
    }
  }

  if (!rows.length) throw new Error("No set passed the checks.");
  const csv = toCsv(rows);
  const batch = validateCsvBatch([{ name: "generated.csv", text: csv }]);
  if (batch.rowErrors.length || batch.batchErrors.length) throw new Error(`Generated CSV is invalid: ${JSON.stringify([...batch.rowErrors, ...batch.batchErrors])}`);
  if (dryRun) {
    console.log(`[dry-run] ${meta.sets.length} set(s), ${rows.length} row(s); nothing written.`);
    return;
  }
  await mkdir(OUTPUT_DIR, { recursive: true });
  const stamp = meta.generatedAt.replace(/[:.]/g, "-");
  const csvPath = join(OUTPUT_DIR, `${stamp}-sets.csv`);
  await writeFile(csvPath, csv, "utf8");
  await writeFile(join(OUTPUT_DIR, `${stamp}-sets.meta.json`), `${JSON.stringify(meta, null, 2)}\n`, "utf8");
  console.log(`Wrote ${meta.sets.length} set(s) to ${csvPath}.`);
  console.log(`Next: npm run questions:import -- "${csvPath}" then npm run ielts:draft-sets -- "${csvPath}"`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

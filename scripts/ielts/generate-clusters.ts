// Drafts IELTS Part 2+3 clusters with OpenAI for admins to review:
//   npm run ielts:generate [-- --count 10] [--topics "music,city parks"] [--dry-run]
// Each cluster is one cue card and 2 x 5 Part 3 questions, generated with structured output and the five sets in
// raw_data/IELTS Test.csv as examples, checked by validateIeltsCluster and against existing cue cards and Part 3
// questions (CSV files, earlier output and, when PROJECT_URL/SECRET_KEY are set, the database). The result is a CSV in
// the question-bank format with status REVIEW and source AI_GENERATED, plus a .meta.json with the model, prompt and
// rejected drafts (for the thesis). Import the CSV at /admin/questions/import, then build sets at /admin/ielts-sets.
import { createClient } from "@supabase/supabase-js";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseCsv, validateCsvBatch, type RawCsvRow } from "../../src/modules/questions/csv";
import {
  clusterCsvRows,
  duplicateReason,
  exampleClustersFromCsv,
  ieltsClusterJsonSchema,
  ieltsGenerationInput,
  ieltsGenerationInstructions,
  nextGroupNumber,
  normalize,
  toCsv,
  validateIeltsCluster,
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
      input: retryNote ? `${input}\n\nThe previous draft was rejected: ${retryNote}. Write a new cluster that fixes this.` : input,
      text: { format: { type: "json_schema", name: "ielts_cluster", strict: true, schema: ieltsClusterJsonSchema } },
    }),
  });
  if (!response.ok) throw new Error(`OpenAI ${response.status}: ${(await response.text()).slice(0, 300)}`);
  const body = (await response.json()) as { output_text?: string; output?: { content?: { type: string; text?: string }[] }[] };
  const text = body.output_text ?? body.output?.flatMap((entry) => entry.content ?? []).find((entry) => entry.type === "output_text")?.text;
  if (!text) throw new Error("OpenAI returned no cluster.");
  return JSON.parse(text);
}

/** Cue cards, Part 3 questions and codes already in the CSVs, earlier output files and (optionally) the database. */
async function loadExisting() {
  const files = [BANK_CSV];
  for (const name of await readdir(OUTPUT_DIR).catch(() => [] as string[])) if (name.endsWith(".csv")) files.push(join(OUTPUT_DIR, name));
  const rows: RawCsvRow[] = [];
  for (const file of files) rows.push(...parseCsv(await readFile(file, "utf8")));
  const items = rows.map((row) => ({ code: String(row.code), type: String(row.type), prompt: String(row.prompt) }));

  const url = process.env.PROJECT_URL?.trim();
  const secretKey = process.env.SECRET_KEY?.trim();
  if (url && secretKey) {
    const db = createClient(url, secretKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data, error } = await db.from("questions").select("code,prompt_text,question_types!inner(code)")
      .in("question_types.code", ["IELTS_PART_2_CUE_CARD", "IELTS_PART_3"]);
    if (error) throw new Error(`load questions: ${error.message}`);
    for (const row of (data ?? []) as { code: string; prompt_text: string; question_types: { code: string } | { code: string }[] }[]) {
      const type = Array.isArray(row.question_types) ? row.question_types[0]?.code : row.question_types.code;
      items.push({ code: row.code, type, prompt: row.prompt_text });
    }
  } else {
    console.warn("PROJECT_URL/SECRET_KEY not set: duplicate checks use the CSV files only.");
  }
  return {
    bankRows: parseCsv(await readFile(BANK_CSV, "utf8")),
    codes: items.map((item) => item.code),
    cueCards: [...new Set(items.filter((item) => item.type === "IELTS_PART_2_CUE_CARD").map((item) => item.prompt))],
    part3: new Set(items.filter((item) => item.type === "IELTS_PART_3").map((item) => normalize(item.prompt))),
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
  const examples = exampleClustersFromCsv(existing.bankRows);
  let groupNumber = nextGroupNumber(existing.codes);
  const rows: ReturnType<typeof clusterCsvRows> = [];
  const meta = {
    generatedAt: new Date().toISOString(),
    model,
    instructions: ieltsGenerationInstructions,
    schema: ieltsClusterJsonSchema,
    exampleSets: examples.map((example) => example.setCode),
    clusters: [] as { groupCode: string; input: string; attempts: number }[],
    rejected: [] as { input: string; draft: unknown; reason: string }[],
  };

  for (let index = 0; index < count; index += 1) {
    const input = ieltsGenerationInput({ examples, usedCueCards: existing.cueCards, topicHint: topics[index] ?? null });
    let note: string | null = null;
    let done = false;
    for (let attempt = 1; attempt <= 2 && !done; attempt += 1) {
      let raw: unknown = null;
      try {
        raw = await generate(model, input, note);
        const draft = validateIeltsCluster(raw);
        const duplicate = duplicateReason(draft, existing);
        if (duplicate) throw new Error(duplicate);
        const clusterRows = clusterCsvRows(draft, groupNumber);
        rows.push(...clusterRows);
        meta.clusters.push({ groupCode: clusterRows[0].group_code, input, attempts: attempt });
        existing.cueCards.push(draft.cueCard.prompt);
        for (const question of draft.part3.flatMap((entry) => entry.questions)) existing.part3.add(normalize(question));
        console.log(`${clusterRows[0].group_code}: ${draft.cueCard.prompt}`);
        groupNumber += 1;
        done = true;
      } catch (error) {
        note = error instanceof Error ? error.message : String(error);
        meta.rejected.push({ input, draft: raw, reason: note });
        console.warn(`Cluster ${index + 1}, attempt ${attempt} rejected: ${note}`);
      }
    }
  }

  if (!rows.length) throw new Error("No cluster passed the checks.");
  const csv = toCsv(rows);
  const batch = validateCsvBatch([{ name: "generated.csv", text: csv }]);
  if (batch.rowErrors.length || batch.batchErrors.length) throw new Error(`Generated CSV is invalid: ${JSON.stringify(batch.rowErrors.concat(batch.batchErrors as never))}`);
  if (dryRun) {
    console.log(`[dry-run] ${meta.clusters.length} cluster(s), ${rows.length} row(s); nothing written.`);
    return;
  }
  await mkdir(OUTPUT_DIR, { recursive: true });
  const stamp = meta.generatedAt.replace(/[:.]/g, "-");
  const csvPath = join(OUTPUT_DIR, `${stamp}-clusters.csv`);
  await writeFile(csvPath, csv, "utf8");
  await writeFile(join(OUTPUT_DIR, `${stamp}-clusters.meta.json`), `${JSON.stringify(meta, null, 2)}\n`, "utf8");
  console.log(`Wrote ${meta.clusters.length} cluster(s) to ${csvPath}. Import it at /admin/questions/import.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

import { CODE_PATTERN, SLUG_PATTERN, type RawCsvRow } from "./csv";

/**
 * AI drafting of IELTS Part 2+3 clusters (`npm run ielts:generate`, docs/architecture/ielts-test-sets.md). Pure: the
 * script calls OpenAI with these instructions, a strict JSON schema and the existing sets as examples, validates and
 * de-duplicates each draft, and writes question-bank CSV rows with status REVIEW for an admin to import and check.
 */

export type IeltsClusterDraft = {
  cueCard: { topic: string; prompt: string; bullets: string[] };
  part3: { topic: string; questions: string[] }[];
};

export const IELTS_CLUSTER_SHAPE = { bullets: 5, part3Topics: 2, part3PerTopic: 5 } as const;

export const ieltsClusterJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["cueCard", "part3"],
  properties: {
    cueCard: {
      type: "object",
      additionalProperties: false,
      required: ["topic", "prompt", "bullets"],
      properties: {
        topic: { type: "string", description: "Lowercase hyphenated slug, e.g. 'favourite-books'." },
        prompt: { type: "string", description: "One sentence starting with 'Describe'." },
        bullets: { type: "array", items: { type: "string" }, description: "Four 'You should say' points, then one starting with 'explain'." },
      },
    },
    part3: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["topic", "questions"],
        properties: {
          topic: { type: "string", description: "Lowercase hyphenated slug of the discussion sub-topic." },
          questions: { type: "array", items: { type: "string" } },
        },
      },
    },
  },
} as const;

export const ieltsGenerationInstructions = [
  "You write original IELTS Speaking Part 2 and Part 3 material for a practice app used by Vietnamese adult learners.",
  "Return one cluster: a Part 2 cue card and its Part 3 discussion questions.",
  "Cue card: `prompt` is one sentence starting with 'Describe' about a personal experience, person, place, object or event.",
  "`bullets` has exactly 5 items in lower case without trailing punctuation: four 'You should say' points (what/when/where/who/how),",
  "then a final point starting with 'explain'. Do not include the words 'You should say'.",
  "Part 3: exactly 2 sub-topics that widen the cue card to society in general, each with exactly 5 questions.",
  "Part 3 questions are abstract and ask for opinions, comparisons, causes or predictions; each is one sentence ending with '?'.",
  "Order each sub-topic from easier to harder. Questions within the cluster must not repeat each other.",
  "Topics are lowercase hyphenated slugs of 1 to 4 English words.",
  "Write natural British English at IELTS band 6-7 difficulty. Do not copy questions from published IELTS books or past papers.",
  "The cue card must be clearly different from every cue card listed under 'Already used'.",
].join("\n");

export type ExampleCluster = { setCode: string; cueCard: IeltsClusterDraft["cueCard"]; part3: IeltsClusterDraft["part3"] };

/** Existing sets from the bank CSV, as few-shot examples: cue card plus its Part 3 grouped by topic in code order. */
export function exampleClustersFromCsv(rows: readonly RawCsvRow[]): ExampleCluster[] {
  const sets = new Map<string, ExampleCluster>();
  for (const row of [...rows].sort((a, b) => String(a.code).localeCompare(String(b.code)))) {
    const match = String(row.code).match(/^IELTS_(T\d+)_P([23])_\d+$/);
    if (!match) continue;
    const [, setCode, part] = match;
    const cluster = sets.get(setCode) ?? { setCode, cueCard: { topic: "", prompt: "", bullets: [] }, part3: [] };
    sets.set(setCode, cluster);
    if (part === "2") {
      cluster.cueCard = { topic: String(row.topic), prompt: String(row.prompt), bullets: String(row.bullets ?? "").split("|").map((b) => b.trim()).filter(Boolean) };
    } else {
      const topic = String(row.topic);
      const group = cluster.part3.find((entry) => entry.topic === topic) ?? cluster.part3[cluster.part3.push({ topic, questions: [] }) - 1];
      group.questions.push(String(row.prompt));
    }
  }
  return [...sets.values()].filter((cluster) => cluster.cueCard.prompt);
}

export function ieltsGenerationInput(input: { examples: ExampleCluster[]; usedCueCards: string[]; topicHint: string | null }): string {
  const examples = input.examples.map((example) => JSON.stringify({ cueCard: example.cueCard, part3: example.part3 })).join("\n");
  return [
    `Examples of finished clusters (match their format and difficulty, not their topics):\n${examples}`,
    `Already used:\n${input.usedCueCards.map((prompt) => `- ${prompt}`).join("\n")}`,
    input.topicHint ? `Write the cluster about: ${input.topicHint}.` : "Choose a common everyday theme not covered above.",
  ].join("\n\n");
}

const clean = (value: unknown) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "");

/** Checks the draft against the shape the instructions ask for. Throws a short reason, which is sent back on retry. */
export function validateIeltsCluster(value: unknown): IeltsClusterDraft {
  const body = (value ?? {}) as { cueCard?: { topic?: unknown; prompt?: unknown; bullets?: unknown }; part3?: unknown };
  const problems: string[] = [];
  const cueCard = {
    topic: clean(body.cueCard?.topic),
    prompt: clean(body.cueCard?.prompt),
    bullets: Array.isArray(body.cueCard?.bullets) ? body.cueCard.bullets.map(clean).filter(Boolean) : [],
  };
  if (!SLUG_PATTERN.test(cueCard.topic)) problems.push("cueCard.topic must be a lowercase slug");
  if (!/^Describe\b/.test(cueCard.prompt) || cueCard.prompt.length > 200) problems.push("cueCard.prompt must start with 'Describe' and stay under 200 characters");
  if (cueCard.bullets.length !== IELTS_CLUSTER_SHAPE.bullets || !/^explain\b/i.test(cueCard.bullets.at(-1) ?? "")
    || cueCard.bullets.some((bullet) => bullet.length > 150)) {
    problems.push("cueCard.bullets must be 5 short points, the last starting with 'explain'");
  }
  const part3 = (Array.isArray(body.part3) ? body.part3 : []).map((entry: { topic?: unknown; questions?: unknown }) => ({
    topic: clean(entry?.topic),
    questions: Array.isArray(entry?.questions) ? entry.questions.map(clean).filter(Boolean) : [],
  }));
  if (part3.length !== IELTS_CLUSTER_SHAPE.part3Topics || new Set(part3.map((entry) => entry.topic)).size !== part3.length) {
    problems.push("part3 must have 2 different sub-topics");
  }
  for (const entry of part3) {
    if (!SLUG_PATTERN.test(entry.topic)) problems.push(`part3 topic '${entry.topic}' must be a lowercase slug`);
    if (entry.questions.length !== IELTS_CLUSTER_SHAPE.part3PerTopic || entry.questions.some((q) => !q.endsWith("?") || q.length > 250)) {
      problems.push(`part3 '${entry.topic}' must have 5 questions, each ending with '?'`);
    }
  }
  const all = part3.flatMap((entry) => entry.questions).map(normalize);
  if (new Set(all).size !== all.length) problems.push("part3 questions repeat each other");
  if (problems.length) throw new Error(problems.join("; "));
  return { cueCard, part3 };
}

const STOP_WORDS = new Set(["a", "an", "the", "you", "your", "that", "who", "which", "to", "of", "in", "on", "for", "and", "or", "is", "are", "do", "did", "describe", "have", "has", "had", "would", "like", "it", "this", "about"]);

export function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

function contentWords(text: string): Set<string> {
  return new Set(normalize(text).split(" ").filter((word) => word && !STOP_WORDS.has(word)));
}

/** Jaccard overlap of content words, 0 to 1. */
export function similarity(left: string, right: string): number {
  const a = contentWords(left);
  const b = contentWords(right);
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const word of a) if (b.has(word)) shared += 1;
  return shared / (a.size + b.size - shared);
}

export const CUE_CARD_SIMILARITY_LIMIT = 0.6;

/** Why the draft repeats the bank, or null. Cue cards compare by word overlap, Part 3 questions by normalized text. */
export function duplicateReason(draft: IeltsClusterDraft, existing: { cueCards: string[]; part3: Set<string> }): string | null {
  const close = existing.cueCards.find((prompt) => similarity(prompt, draft.cueCard.prompt) >= CUE_CARD_SIMILARITY_LIMIT);
  if (close) return `cue card is too close to an existing one: "${close}"`;
  const repeated = draft.part3.flatMap((entry) => entry.questions).find((question) => existing.part3.has(normalize(question)));
  return repeated ? `part3 question already exists: "${repeated}"` : null;
}

/** The next free cluster number after IELTS_Gnnn codes already in the bank or in earlier output files. */
export function nextGroupNumber(codes: Iterable<string>): number {
  let highest = 0;
  for (const code of codes) {
    const match = code.match(/^IELTS_G(\d+)_/);
    if (match) highest = Math.max(highest, Number(match[1]));
  }
  return highest + 1;
}

export const GENERATED_CSV_COLUMNS = [
  "code", "mode", "type", "topic", "prompt", "bullets", "difficulty", "status",
  "group_code", "group_title", "group_type", "sequence", "source_name", "license",
] as const;

type CsvRow = Record<(typeof GENERATED_CSV_COLUMNS)[number], string>;

/** Rows of one cluster in the question-bank CSV format: cue card first, then Part 3 in order, all REVIEW. */
export function clusterCsvRows(draft: IeltsClusterDraft, groupNumber: number): CsvRow[] {
  const prefix = `IELTS_G${String(groupNumber).padStart(3, "0")}`;
  const shared = { mode: "IELTS", status: "REVIEW", group_code: `${prefix}_P23`, group_title: draft.cueCard.prompt, group_type: "CUE_CARD_SET", source_name: "AI_GENERATED", license: "AI_GENERATED" };
  if (!CODE_PATTERN.test(shared.group_code)) throw new Error(`Invalid group code ${shared.group_code}.`);
  const rows: CsvRow[] = [{
    ...shared, code: `${prefix}_P2_001`, type: "IELTS_PART_2_CUE_CARD", topic: draft.cueCard.topic, prompt: draft.cueCard.prompt,
    bullets: draft.cueCard.bullets.join("|"), difficulty: "INTERMEDIATE", sequence: "1",
  }];
  draft.part3.flatMap((entry) => entry.questions.map((question) => ({ topic: entry.topic, question }))).forEach(({ topic, question }, index) => {
    rows.push({
      ...shared, code: `${prefix}_P3_${String(index + 1).padStart(3, "0")}`, type: "IELTS_PART_3", topic, prompt: question,
      bullets: "", difficulty: "ADVANCED", sequence: String(index + 2),
    });
  });
  return rows;
}

function csvCell(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

export function toCsv(rows: CsvRow[]): string {
  return [GENERATED_CSV_COLUMNS.join(","), ...rows.map((row) => GENERATED_CSV_COLUMNS.map((column) => csvCell(row[column])).join(","))].join("\n") + "\n";
}

import { CODE_PATTERN, SLUG_PATTERN, type RawCsvRow } from "./csv";

/**
 * AI drafting of whole IELTS test sets (`npm run ielts:generate`, docs/architecture/ielts-test-sets.md). Pure: the
 * script calls OpenAI with these instructions, a strict JSON schema and the existing sets as examples, validates and
 * de-duplicates each draft, and writes question-bank CSV rows with status DRAFT (the live questions_status_check has no REVIEW). `npm run ielts:draft-sets` then
 * turns each imported set into a DRAFT test set for an admin to read and publish.
 *
 * One draft = two new Part 1 clusters (small everyday topics, unrelated to the cue card, as in the real test) and one
 * Part 2+3 cluster (a cue card and two Part 3 sub-topics). New Part 1 clusters keep sharing between sets rare.
 */

type TopicQuestions = { topic: string; questions: string[] };
export type IeltsSetDraft = {
  part1: TopicQuestions[];
  cueCard: { topic: string; prompt: string; bullets: string[] };
  part3: TopicQuestions[];
};

export const IELTS_SET_SHAPE = { part1Topics: 2, part1PerTopic: 5, bullets: 5, part3Topics: 2, part3PerTopic: 5 } as const;

const topicQuestions = (topicDescription: string) => ({
  type: "array",
  items: {
    type: "object",
    additionalProperties: false,
    required: ["topic", "questions"],
    properties: {
      topic: { type: "string", description: topicDescription },
      questions: { type: "array", items: { type: "string" } },
    },
  },
});

export const ieltsSetJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["part1", "cueCard", "part3"],
  properties: {
    part1: topicQuestions("Lowercase hyphenated slug of a small everyday Part 1 topic, e.g. 'morning-routine'."),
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
    part3: topicQuestions("Lowercase hyphenated slug of the discussion sub-topic."),
  },
} as const;

export const ieltsGenerationInstructions = [
  "You write original IELTS Speaking test material for a practice app used by Vietnamese adult learners.",
  "Return one complete test set: Part 1, a Part 2 cue card and its Part 3 discussion questions.",
  "Part 1: exactly 2 small everyday topics (home, routines, hobbies, food, weather, technology use, and so on), each with exactly 5",
  "short personal questions about the candidate's own life, one sentence each ending with '?'. As in the real test, the Part 1",
  "topics are not related to the cue card.",
  "Cue card: `prompt` is one sentence starting with 'Describe' about a personal experience, person, place, object or event.",
  "`bullets` has exactly 5 items in lower case without trailing punctuation: four 'You should say' points (what/when/where/who/how),",
  "then a final point starting with 'explain'. Do not include the words 'You should say'.",
  "Part 3: exactly 2 sub-topics that widen the cue card to society in general, each with exactly 5 questions.",
  "Part 3 questions are abstract and ask for opinions, comparisons, causes or predictions; each is one sentence ending with '?'.",
  "Order each topic from easier to harder. No question may repeat another in the set.",
  "Topics are lowercase hyphenated slugs of 1 to 4 English words.",
  "Write natural British English at IELTS band 6-7 difficulty. Do not copy questions from published IELTS books or past papers.",
  "The cue card must be clearly different from every cue card listed under 'Already used', and the Part 1 topics should differ",
  "from the Part 1 topics listed there.",
].join("\n");

export type ExampleSet = IeltsSetDraft & { setCode: string };

function pushQuestion(list: TopicQuestions[], topic: string, question: string) {
  const entry = list.find((item) => item.topic === topic) ?? list[list.push({ topic, questions: [] }) - 1];
  entry.questions.push(question);
}

/** Existing sets from the bank CSV as few-shot examples: Part 1 by topic, the cue card, Part 3 by topic, in code order. */
export function exampleSetsFromCsv(rows: readonly RawCsvRow[]): ExampleSet[] {
  const sets = new Map<string, ExampleSet>();
  for (const row of [...rows].sort((a, b) => String(a.code).localeCompare(String(b.code)))) {
    const match = String(row.code).match(/^IELTS_(T\d+)_P([123])_\d+$/);
    if (!match) continue;
    const [, setCode, part] = match;
    const set = sets.get(setCode) ?? { setCode, part1: [], cueCard: { topic: "", prompt: "", bullets: [] }, part3: [] };
    sets.set(setCode, set);
    if (part === "2") {
      set.cueCard = { topic: String(row.topic), prompt: String(row.prompt), bullets: String(row.bullets ?? "").split("|").map((b) => b.trim()).filter(Boolean) };
    } else {
      pushQuestion(part === "1" ? set.part1 : set.part3, String(row.topic), String(row.prompt));
    }
  }
  return [...sets.values()].filter((set) => set.cueCard.prompt);
}

export function ieltsGenerationInput(input: { examples: ExampleSet[]; usedCueCards: string[]; usedPart1Topics: string[]; topicHint: string | null }): string {
  // Two Part 1 topics per example keep the prompt short; the examples show the format, not the volume.
  const examples = input.examples.map((example) => JSON.stringify({ part1: example.part1.slice(0, 2), cueCard: example.cueCard, part3: example.part3 })).join("\n");
  return [
    `Examples of finished sets (match their format and difficulty, not their topics):\n${examples}`,
    `Already used cue cards:\n${input.usedCueCards.map((prompt) => `- ${prompt}`).join("\n")}`,
    `Already used Part 1 topics: ${input.usedPart1Topics.join(", ")}`,
    input.topicHint ? `Write the cue card about: ${input.topicHint}.` : "Choose a common everyday theme not covered above for the cue card.",
  ].join("\n\n");
}

const clean = (value: unknown) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "");

function readTopics(value: unknown, part: "part1" | "part3", count: number, perTopic: number, problems: string[]): TopicQuestions[] {
  const topics = (Array.isArray(value) ? value : []).map((entry: { topic?: unknown; questions?: unknown }) => ({
    topic: clean(entry?.topic),
    questions: Array.isArray(entry?.questions) ? entry.questions.map(clean).filter(Boolean) : [],
  }));
  if (topics.length !== count || new Set(topics.map((entry) => entry.topic)).size !== topics.length) {
    problems.push(`${part} must have ${count} different topics`);
  }
  for (const entry of topics) {
    if (!SLUG_PATTERN.test(entry.topic)) problems.push(`${part} topic '${entry.topic}' must be a lowercase slug`);
    if (entry.questions.length !== perTopic || entry.questions.some((q) => !q.endsWith("?") || q.length > 250)) {
      problems.push(`${part} '${entry.topic}' must have ${perTopic} questions, each ending with '?'`);
    }
  }
  return topics;
}

/** Checks the draft against the shape the instructions ask for. Throws a short reason, which is sent back on retry. */
export function validateIeltsSet(value: unknown): IeltsSetDraft {
  const body = (value ?? {}) as { part1?: unknown; cueCard?: { topic?: unknown; prompt?: unknown; bullets?: unknown }; part3?: unknown };
  const problems: string[] = [];
  const part1 = readTopics(body.part1, "part1", IELTS_SET_SHAPE.part1Topics, IELTS_SET_SHAPE.part1PerTopic, problems);
  const cueCard = {
    topic: clean(body.cueCard?.topic),
    prompt: clean(body.cueCard?.prompt),
    bullets: Array.isArray(body.cueCard?.bullets) ? body.cueCard.bullets.map(clean).filter(Boolean) : [],
  };
  if (!SLUG_PATTERN.test(cueCard.topic)) problems.push("cueCard.topic must be a lowercase slug");
  if (!/^Describe\b/.test(cueCard.prompt) || cueCard.prompt.length > 200) problems.push("cueCard.prompt must start with 'Describe' and stay under 200 characters");
  if (cueCard.bullets.length !== IELTS_SET_SHAPE.bullets || !/^explain\b/i.test(cueCard.bullets.at(-1) ?? "")
    || cueCard.bullets.some((bullet) => bullet.length > 150)) {
    problems.push("cueCard.bullets must be 5 short points, the last starting with 'explain'");
  }
  const part3 = readTopics(body.part3, "part3", IELTS_SET_SHAPE.part3Topics, IELTS_SET_SHAPE.part3PerTopic, problems);
  const all = [...part1, ...part3].flatMap((entry) => entry.questions).map(normalize);
  if (new Set(all).size !== all.length) problems.push("questions repeat each other");
  if (problems.length) throw new Error(problems.join("; "));
  return { part1, cueCard, part3 };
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

/** Why the draft repeats the bank, or null. Cue cards compare by word overlap, other questions by normalized text. */
export function duplicateReason(draft: IeltsSetDraft, existing: { cueCards: string[]; questions: Set<string> }): string | null {
  const close = existing.cueCards.find((prompt) => similarity(prompt, draft.cueCard.prompt) >= CUE_CARD_SIMILARITY_LIMIT);
  if (close) return `cue card is too close to an existing one: "${close}"`;
  const repeated = [...draft.part1, ...draft.part3].flatMap((entry) => entry.questions).find((question) => existing.questions.has(normalize(question)));
  return repeated ? `question already exists: "${repeated}"` : null;
}

/** The next free set number after IELTS_Gnnn codes already in the bank or in earlier output files. */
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

export const titleFromSlug = (slug: string) => slug.split("-").filter(Boolean).map((part) => part[0].toUpperCase() + part.slice(1)).join(" ");
const pad = (value: number) => String(value).padStart(3, "0");

/**
 * Rows of one set in the question-bank CSV format, all DRAFT. Clusters: IELTS_Gnnn_P1_<TOPIC> (TOPIC_SET) for each
 * Part 1 topic, and IELTS_Gnnn_P23 (CUE_CARD_SET) with the cue card first and Part 3 in order.
 */
export function setCsvRows(draft: IeltsSetDraft, setNumber: number): CsvRow[] {
  const prefix = `IELTS_G${pad(setNumber)}`;
  const source = { mode: "IELTS", status: "DRAFT", source_name: "AI_GENERATED", license: "AI_GENERATED" };
  const rows: CsvRow[] = [];
  draft.part1.forEach((entry, topicIndex) => {
    const group = `${prefix}_P1_${entry.topic.toUpperCase().replaceAll("-", "_")}`;
    if (!CODE_PATTERN.test(group)) throw new Error(`Invalid group code ${group}.`);
    entry.questions.forEach((question, index) => rows.push({
      ...source, code: `${prefix}_P1_${pad(topicIndex * IELTS_SET_SHAPE.part1PerTopic + index + 1)}`, type: "IELTS_PART_1", topic: entry.topic,
      prompt: question, bullets: "", difficulty: "INTERMEDIATE", group_code: group, group_title: titleFromSlug(entry.topic), group_type: "TOPIC_SET", sequence: String(index + 1),
    }));
  });
  const cue = { ...source, group_code: `${prefix}_P23`, group_title: draft.cueCard.prompt, group_type: "CUE_CARD_SET" };
  rows.push({
    ...cue, code: `${prefix}_P2_001`, type: "IELTS_PART_2_CUE_CARD", topic: draft.cueCard.topic, prompt: draft.cueCard.prompt,
    bullets: draft.cueCard.bullets.join("|"), difficulty: "INTERMEDIATE", sequence: "1",
  });
  draft.part3.flatMap((entry) => entry.questions.map((question) => ({ topic: entry.topic, question }))).forEach(({ topic, question }, index) => {
    rows.push({ ...cue, code: `${prefix}_P3_${pad(index + 1)}`, type: "IELTS_PART_3", topic, prompt: question, bullets: "", difficulty: "ADVANCED", sequence: String(index + 2) });
  });
  return rows;
}

function csvCell(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

export function toCsv(rows: CsvRow[]): string {
  return [GENERATED_CSV_COLUMNS.join(","), ...rows.map((row) => GENERATED_CSV_COLUMNS.map((column) => csvCell(row[column])).join(","))].join("\n") + "\n";
}

export type SetDraftPlan = { code: string; title: string; part1GroupCodes: string[]; part23GroupCode: string };

/** One DRAFT test set per IELTS_Gnnn set in a generated CSV: its Part 1 clusters in order and its Part 2+3 cluster. */
export function setPlansFromRows(rows: readonly RawCsvRow[]): SetDraftPlan[] {
  const plans = new Map<string, SetDraftPlan>();
  for (const row of rows) {
    const match = String(row.code).match(/^IELTS_(G\d+)_P([123])_\d+$/);
    if (!match) continue;
    const [, setNo, part] = match;
    const plan = plans.get(setNo) ?? { code: `IELTS_${setNo}`, title: setNo, part1GroupCodes: [], part23GroupCode: "" };
    plans.set(setNo, plan);
    const group = String(row.group_code);
    if (part === "1" && !plan.part1GroupCodes.includes(group)) plan.part1GroupCodes.push(group);
    if (part !== "1") plan.part23GroupCode = group;
    if (part === "2") plan.title = `${setNo} · ${titleFromSlug(String(row.topic))}`;
  }
  return [...plans.values()].filter((plan) => plan.part1GroupCodes.length && plan.part23GroupCode);
}

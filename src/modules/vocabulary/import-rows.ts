// Vocabulary JSONL validation, shared by `npm run vocabulary:import` and the admin import preview.
// Pure: no database access. Every line is checked and reported with its line number. Messages stay in
// English because they name JSONL fields.

export const VOCABULARY_LEVELS = ["BEGINNER", "INTERMEDIATE", "ADVANCED"] as const;
export const CEFR_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
export const VOCABULARY_STATUSES = ["DRAFT", "ACTIVE", "ARCHIVED"] as const;

const cefrByLevel: Record<string, readonly string[]> = {
  BEGINNER: ["A1", "A2"],
  INTERMEDIATE: ["B1", "B2"],
  ADVANCED: ["C1", "C2"],
};

/** Mirrors the vocabulary_items CHECK: a CEFR label must sit inside its selection level. */
export function cefrMatchesLevel(level: string, cefr: string | null | undefined): boolean {
  return !cefr || Boolean(cefrByLevel[level]?.includes(cefr));
}

export type TopicLike = { id: string; slug: string; is_active: boolean; mode_id: string | null };

export function isActiveGeneralTopic(topic: TopicLike | undefined, generalModeId: string): boolean {
  return Boolean(topic && topic.is_active && topic.mode_id === generalModeId);
}

type RawRow = Record<string, any>;

export function resolveTopicId(row: RawRow, topicById: Map<string, TopicLike>, topicBySlug: Map<string, TopicLike>): string | null {
  if (row.topic_id && topicById.has(row.topic_id)) return row.topic_id;
  if (row.topic_slug && topicBySlug.has(row.topic_slug)) return topicBySlug.get(row.topic_slug)!.id;
  return null;
}

/**
 * `requireActiveTopic` is true for the CLI (as before). The admin import allows hidden General topics, so a
 * new topic can be filled with words before it is shown to learners.
 */
export function validateImportRow(
  row: RawRow,
  topicById: Map<string, TopicLike>,
  topicBySlug: Map<string, TopicLike>,
  generalModeId: string,
  { requireActiveTopic = true }: { requireActiveTopic?: boolean } = {},
): { errors: string[]; topicId: string | null } {
  const errors: string[] = [];
  if (!row.word?.trim?.()) errors.push("word is required");
  if (!row.meaning_vi?.trim?.()) errors.push("meaning_vi is required");
  if (!row.example_sentence?.trim?.()) errors.push("example_sentence is required");
  if (!(VOCABULARY_LEVELS as readonly string[]).includes(row.level)) {
    errors.push("level must be BEGINNER, INTERMEDIATE, or ADVANCED");
  }
  if (row.cefr_level && !(CEFR_LEVELS as readonly string[]).includes(row.cefr_level)) {
    errors.push("cefr_level must be A1, A2, B1, B2, C1, or C2");
  } else if (row.cefr_level && (VOCABULARY_LEVELS as readonly string[]).includes(row.level) && !cefrMatchesLevel(row.level, row.cefr_level)) {
    errors.push(`cefr_level ${row.cefr_level} does not match level ${row.level}`);
  }
  if (row.status && !(VOCABULARY_STATUSES as readonly string[]).includes(row.status)) {
    errors.push("status must be DRAFT, ACTIVE, or ARCHIVED");
  }
  const topicId = resolveTopicId(row, topicById, topicBySlug);
  if (!topicId) errors.push("topic_id or topic_slug must map to an existing topic");
  else {
    const topic = topicById.get(topicId)!;
    const usable = requireActiveTopic ? isActiveGeneralTopic(topic, generalModeId) : topic.mode_id === generalModeId;
    if (!usable) errors.push(`topic ${topic.slug} is not ${requireActiveTopic ? "an active " : "a "}General topic`);
  }
  if (!row.source || !row.source_ref) errors.push("source and source_ref are required for idempotent import");
  return { errors, topicId };
}

export type VocabularyRecord = {
  line: number;
  source: string;
  sourceRef: string;
  topicId: string;
  word: string;
  meaningVi: string;
  definitionEn: string | null;
  exampleSentence: string;
  pronunciationIpa: string | null;
  level: string;
  cefrLevel: string | null;
  status: string | null;
};

export type LineError = { line: number; key: string | null; word: string | null; errors: string[] };

export function vocabularyKey(source: string, sourceRef: string) {
  return `${source}::${sourceRef}`;
}

/** Validates a whole JSONL file. Blank lines are skipped; a duplicate source/source_ref is an error. */
export function validateJsonl(
  text: string,
  topics: TopicLike[],
  generalModeId: string,
  options: { requireActiveTopic?: boolean } = {},
): { records: VocabularyRecord[]; errors: LineError[] } {
  const topicById = new Map(topics.map((topic) => [topic.id, topic]));
  const topicBySlug = new Map(topics.filter((topic) => topic.mode_id === generalModeId).map((topic) => [topic.slug, topic]));
  const records: VocabularyRecord[] = [];
  const errors: LineError[] = [];
  const seen = new Map<string, number>();

  text.split(/\r?\n/).forEach((raw, index) => {
    const line = index + 1;
    if (!raw.trim()) return;
    let row: RawRow;
    try {
      row = JSON.parse(raw);
      if (!row || typeof row !== "object" || Array.isArray(row)) throw new Error("not an object");
    } catch {
      errors.push({ line, key: null, word: null, errors: ["line is not a JSON object"] });
      return;
    }
    const key = row.source && row.source_ref ? vocabularyKey(String(row.source), String(row.source_ref)) : null;
    const result = validateImportRow(row, topicById, topicBySlug, generalModeId, options);
    if (key && seen.has(key)) result.errors.push(`duplicate source/source_ref in file (first seen at line ${seen.get(key)})`);
    if (result.errors.length) {
      errors.push({ line, key, word: typeof row.word === "string" ? row.word : null, errors: result.errors });
      return;
    }
    seen.set(key!, line);
    records.push({
      line,
      source: String(row.source),
      sourceRef: String(row.source_ref),
      topicId: result.topicId!,
      word: row.word.trim(),
      meaningVi: row.meaning_vi.trim(),
      definitionEn: typeof row.definition_en === "string" && row.definition_en.trim() ? row.definition_en.trim() : null,
      exampleSentence: row.example_sentence.trim(),
      pronunciationIpa: typeof row.pronunciation_ipa === "string" && row.pronunciation_ipa.trim() ? row.pronunciation_ipa.trim() : null,
      level: row.level,
      cefrLevel: row.cefr_level || null,
      status: row.status || null,
    });
  });

  return { records, errors };
}

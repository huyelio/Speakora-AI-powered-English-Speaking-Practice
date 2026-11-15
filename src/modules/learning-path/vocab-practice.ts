/**
 * Vocabulary practice for a roadmap step (VOCAB activity). The learner answers one question per word; a wrong answer
 * brings the word back later. The server accepts the completion only with a passed answer sheet.
 */

export type PracticeWord = { en: string; vi: string; example: string };
export type PracticeKind = "MEANING" | "LISTEN";
export type PracticeQuestion = { word: PracticeWord; kind: PracticeKind; options: string[] };

/** Word → the word the learner finally chose for it. */
export type VocabAnswers = Record<string, string>;

const OPTION_COUNT = 4;

function normalize(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
}

/** One question for a word: the word plus up to three other words of the step as options, shuffled. */
export function buildQuestion(word: PracticeWord, words: readonly PracticeWord[], kind: PracticeKind, random: () => number = Math.random): PracticeQuestion {
  const others = shuffle(words.filter((entry) => normalize(entry.en) !== normalize(word.en)), random).slice(0, OPTION_COUNT - 1);
  return { word, kind, options: shuffle([word.en, ...others.map((entry) => entry.en)], random) };
}

/** The first round: every word once, in random order; listening alternates with meaning when audio is available. */
export function buildRound(words: readonly PracticeWord[], canListen: boolean, random: () => number = Math.random): PracticeQuestion[] {
  return shuffle(words, random).map((word, index) => buildQuestion(word, words, canListen && index % 2 === 1 ? "LISTEN" : "MEANING", random));
}

export function isCorrect(question: PracticeQuestion, choice: string) {
  return normalize(choice) === normalize(question.word.en);
}

/** True only when the answers cover exactly the step's words and every answer is the word itself. */
export function vocabPracticePassed(words: readonly PracticeWord[], answers: VocabAnswers | undefined): boolean {
  if (!answers || words.length === 0) return false;
  const expected = new Set(words.map((word) => normalize(word.en)));
  const given = Object.entries(answers).map(([word, choice]) => [normalize(word), normalize(choice)] as const);
  if (given.length !== expected.size) return false;
  return given.every(([word, choice]) => expected.has(word) && word === choice)
    && new Set(given.map(([word]) => word)).size === expected.size;
}

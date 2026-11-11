import { msg } from "../../../i18n/translate";
import type { CatalogActivity, CatalogUnit, ReviewSkillTag } from "./types";

/**
 * "Giao tiếp hằng ngày" A1 branch, six units. Drafted 2026-11-05; the vocabulary, sentence patterns and the A1 fit of
 * each speaking question still need the team's content review (spec §2.1). Speaking questions are referenced by
 * `questions.code`; `GENERAL_SOCIAL_SITUATIONS_B_006..008` were added to `raw_data/General English Topics.csv` for this branch.
 */

type Word = { en: string; vi: string; example: string };
type Pattern = { pattern: string; vi: string; examples: string[] };

type UnitInput = {
  key: string;
  id: string;
  orderIndex: number;
  title: string;
  objective: string;
  prerequisites: string[];
  words: Word[];
  patterns: Pattern[];
  speaking: { topicSlug: string; questionCodes: string[] };
  pronunciation: { topicSlug: string; words: string[] };
  roleplay?: string;
};

const titles = {
  vocab: msg("Từ vựng cần dùng"),
  grammar: msg("Mẫu câu"),
  pronunciation: msg("Phát âm từ trọng tâm"),
  speaking: msg("Luyện nói theo bài"),
  roleplay: msg("Hội thoại AI"),
};

function unit(input: UnitInput): CatalogUnit {
  const activityId = (suffix: string) => `A1_${input.key}_${suffix}`;
  const activities: CatalogActivity[] = [
    { id: activityId("VOCAB"), version: 1, type: "VOCAB", required: true, title: titles.vocab, orderIndex: 1, estimatedMinutes: 3,
      preview: { words: input.words }, source: { kind: "INLINE" } },
    { id: activityId("GRAMMAR"), version: 1, type: "GRAMMAR_TIP", required: true, title: titles.grammar, orderIndex: 2, estimatedMinutes: 2,
      preview: { patterns: input.patterns }, source: { kind: "INLINE" } },
    { id: activityId("PRONUNCIATION"), version: 1, type: "PRONUNCIATION", required: false, title: titles.pronunciation, orderIndex: 3, estimatedMinutes: 3,
      preview: { words: input.pronunciation.words }, source: { kind: "VOCAB_TOPIC_LINK", topicSlug: input.pronunciation.topicSlug } },
    { id: activityId("SPEAKING"), version: 1, type: "SPEAKING", required: true, title: titles.speaking, orderIndex: 4, estimatedMinutes: 7,
      source: { kind: "GENERAL_PRACTICE", ...input.speaking } },
  ];
  if (input.roleplay) {
    activities.push({ id: activityId("ROLEPLAY"), version: 1, type: "ROLEPLAY", required: false, title: titles.roleplay, orderIndex: 5,
      estimatedMinutes: 6, source: { kind: "CONVERSATION_SCENARIO", scenarioKey: input.roleplay } });
  }
  const reviewMap: Partial<Record<ReviewSkillTag, string>> = {
    VOCABULARY: activityId("VOCAB"), GRAMMAR: activityId("GRAMMAR"), FLUENCY: activityId("SPEAKING"), COHERENCE: activityId("SPEAKING"),
  };
  return {
    id: input.id, version: 1, status: "PUBLISHED", goalCodes: ["DAILY_COMMUNICATION"], contentLevel: "A1",
    title: input.title, objective: input.objective, orderIndex: input.orderIndex,
    prerequisites: input.prerequisites.map((unitId) => ({ unitId, unitVersion: 1 })),
    activities, reviewMap,
  };
}

export const a1DailyCommunicationUnits: CatalogUnit[] = [
  unit({
    key: "GREETINGS", id: "UNIT_A1_GREETINGS", orderIndex: 1, prerequisites: [],
    title: msg("Chào hỏi cơ bản"),
    objective: msg("Chào hỏi, hỏi thăm và tạm biệt bằng những câu ngắn."),
    words: [
      { en: "hello", vi: "xin chào", example: "Hello, Minh!" },
      { en: "good morning", vi: "chào buổi sáng", example: "Good morning, teacher." },
      { en: "goodbye", vi: "tạm biệt", example: "Goodbye, see you tomorrow." },
      { en: "see you later", vi: "hẹn gặp lại", example: "See you later, Lan." },
      { en: "nice to meet you", vi: "rất vui được gặp bạn", example: "Nice to meet you, too." },
      { en: "how are you", vi: "bạn khỏe không", example: "Hi, how are you today?" },
      { en: "fine", vi: "khỏe, ổn", example: "I'm fine, thank you." },
      { en: "thanks", vi: "cảm ơn", example: "Thanks, and you?" },
    ],
    patterns: [
      { pattern: "Hello, I'm ___.", vi: "Chào, mình là ___.", examples: ["Hello, I'm Nam.", "Hi, I'm Linh."] },
      { pattern: "How are you? — I'm fine, thanks.", vi: "Bạn khỏe không? — Mình khỏe, cảm ơn.", examples: ["How are you? — I'm fine, thanks. And you?"] },
      { pattern: "Nice to meet you.", vi: "Rất vui được gặp bạn.", examples: ["Nice to meet you, Mai.", "Nice to meet you, too."] },
    ],
    speaking: { topicSlug: "social-situations", questionCodes: ["GENERAL_SOCIAL_SITUATIONS_B_001", "GENERAL_SOCIAL_SITUATIONS_B_003", "GENERAL_SOCIAL_SITUATIONS_B_006"] },
    pronunciation: { topicSlug: "social-situations", words: ["hello", "morning", "thanks"] },
  }),
  unit({
    key: "INTRO", id: "UNIT_A1_INTRO", orderIndex: 2, prerequisites: ["UNIT_A1_GREETINGS"],
    title: msg("Giới thiệu bản thân"),
    objective: msg("Tự giới thiệu tên, nơi ở và sở thích bằng các câu đơn giản."),
    words: [
      { en: "name", vi: "tên", example: "My name is Hoa." },
      { en: "live", vi: "sống", example: "I live in Da Nang." },
      { en: "from", vi: "đến từ", example: "I'm from Hue." },
      { en: "city", vi: "thành phố", example: "Hanoi is a big city." },
      { en: "student", vi: "học sinh, sinh viên", example: "I'm a student." },
      { en: "job", vi: "công việc", example: "My job is nurse." },
      { en: "hobby", vi: "sở thích", example: "My hobby is reading." },
      { en: "like", vi: "thích", example: "I like music." },
    ],
    patterns: [
      { pattern: "My name is ___.", vi: "Tên mình là ___.", examples: ["My name is Tuan."] },
      { pattern: "I'm from ___. I live in ___.", vi: "Mình đến từ ___. Mình sống ở ___.", examples: ["I'm from Nghe An. I live in Hanoi."] },
      { pattern: "I'm a ___ and I like ___.", vi: "Mình là ___ và mình thích ___.", examples: ["I'm a student and I like football."] },
    ],
    speaking: { topicSlug: "social-situations", questionCodes: ["GENERAL_SOCIAL_SITUATIONS_B_002", "GENERAL_SOCIAL_SITUATIONS_B_007", "GENERAL_SOCIAL_SITUATIONS_B_008"] },
    pronunciation: { topicSlug: "social-situations", words: ["name", "live", "city"] },
    roleplay: "party-meeting-v1",
  }),
  unit({
    key: "FAMILY", id: "UNIT_A1_FAMILY", orderIndex: 3, prerequisites: ["UNIT_A1_INTRO"],
    title: msg("Nói về gia đình"),
    objective: msg("Giới thiệu các thành viên trong gia đình và người sống cùng bạn."),
    words: [
      { en: "mother", vi: "mẹ", example: "My mother is a teacher." },
      { en: "father", vi: "bố", example: "My father works in a bank." },
      { en: "brother", vi: "anh, em trai", example: "I have one brother." },
      { en: "sister", vi: "chị, em gái", example: "My sister is ten." },
      { en: "parents", vi: "bố mẹ", example: "I live with my parents." },
      { en: "family", vi: "gia đình", example: "My family is small." },
      { en: "live with", vi: "sống cùng", example: "I live with my grandmother." },
      { en: "years old", vi: "tuổi", example: "He is twenty years old." },
    ],
    patterns: [
      { pattern: "I have ___ brother(s)/sister(s).", vi: "Mình có ___ anh/em trai, chị/em gái.", examples: ["I have two sisters."] },
      { pattern: "This is my ___.", vi: "Đây là ___ của mình.", examples: ["This is my father."] },
      { pattern: "He/She is ___ years old.", vi: "Anh ấy/Cô ấy ___ tuổi.", examples: ["She is eight years old."] },
    ],
    speaking: { topicSlug: "family-and-friends", questionCodes: ["GENERAL_FAMILY_FRIENDS_B_001", "GENERAL_FAMILY_FRIENDS_B_002", "GENERAL_FAMILY_FRIENDS_B_005"] },
    pronunciation: { topicSlug: "family-and-friends", words: ["mother", "brother", "three"] },
  }),
  unit({
    key: "ROUTINE", id: "UNIT_A1_ROUTINE", orderIndex: 4, prerequisites: ["UNIT_A1_INTRO"],
    title: msg("Thói quen hằng ngày"),
    objective: msg("Kể những việc bạn thường làm trong một ngày."),
    words: [
      { en: "get up", vi: "thức dậy", example: "I get up at six." },
      { en: "have breakfast", vi: "ăn sáng", example: "I have breakfast at home." },
      { en: "go to work", vi: "đi làm", example: "I go to work by bus." },
      { en: "go to school", vi: "đi học", example: "My brother goes to school at seven." },
      { en: "every day", vi: "mỗi ngày", example: "I walk every day." },
      { en: "usually", vi: "thường", example: "I usually drink tea." },
      { en: "in the morning", vi: "vào buổi sáng", example: "I read in the morning." },
      { en: "go to bed", vi: "đi ngủ", example: "I go to bed at ten." },
    ],
    patterns: [
      { pattern: "I get up at ___.", vi: "Mình thức dậy lúc ___.", examples: ["I get up at half past six."] },
      { pattern: "I usually ___ in the morning.", vi: "Buổi sáng mình thường ___.", examples: ["I usually cook in the morning."] },
      { pattern: "Before bed, I ___.", vi: "Trước khi ngủ, mình ___.", examples: ["Before bed, I read a book."] },
    ],
    speaking: { topicSlug: "daily-routine", questionCodes: ["GENERAL_DAILY_ROUTINE_B_001", "GENERAL_DAILY_ROUTINE_B_002", "GENERAL_DAILY_ROUTINE_B_005"] },
    pronunciation: { topicSlug: "daily-routine", words: ["usually", "breakfast", "work"] },
  }),
  unit({
    key: "FOOD", id: "UNIT_A1_FOOD", orderIndex: 5, prerequisites: ["UNIT_A1_INTRO"],
    title: msg("Đồ ăn và thức uống"),
    objective: msg("Nói món bạn thích và gọi đồ ăn, đồ uống đơn giản."),
    words: [
      { en: "rice", vi: "cơm, gạo", example: "I eat rice every day." },
      { en: "noodles", vi: "mì, bún, phở", example: "I like beef noodles." },
      { en: "coffee", vi: "cà phê", example: "A coffee, please." },
      { en: "tea", vi: "trà", example: "I drink green tea." },
      { en: "water", vi: "nước", example: "Can I have some water?" },
      { en: "lunch", vi: "bữa trưa", example: "I have lunch at noon." },
      { en: "dinner", vi: "bữa tối", example: "We have dinner at seven." },
      { en: "delicious", vi: "ngon", example: "This soup is delicious." },
    ],
    patterns: [
      { pattern: "I like / I don't like ___.", vi: "Mình thích / không thích ___.", examples: ["I like fish. I don't like spicy food."] },
      { pattern: "I'd like ___, please.", vi: "Cho mình ___ nhé.", examples: ["I'd like an iced coffee, please."] },
      { pattern: "I usually drink ___ with ___.", vi: "Mình thường uống ___ khi ăn ___.", examples: ["I usually drink tea with lunch."] },
    ],
    speaking: { topicSlug: "food-and-cooking", questionCodes: ["GENERAL_FOOD_COOKING_B_001", "GENERAL_FOOD_COOKING_B_002", "GENERAL_FOOD_COOKING_B_005"] },
    pronunciation: { topicSlug: "food-and-cooking", words: ["water", "coffee", "would"] },
    roleplay: "ordering-at-a-cafe-v1",
  }),
  unit({
    key: "FREE_TIME", id: "UNIT_A1_FREE_TIME", orderIndex: 6, prerequisites: ["UNIT_A1_INTRO"],
    title: msg("Thời gian rảnh và sở thích"),
    objective: msg("Kể bạn thường làm gì lúc rảnh và điều bạn muốn thử."),
    words: [
      { en: "free time", vi: "thời gian rảnh", example: "In my free time, I swim." },
      { en: "weekend", vi: "cuối tuần", example: "I visit my grandparents at the weekend." },
      { en: "play", vi: "chơi", example: "I play badminton." },
      { en: "watch", vi: "xem", example: "I watch films on Sunday." },
      { en: "read", vi: "đọc", example: "I read comics." },
      { en: "music", vi: "âm nhạc", example: "I listen to music every day." },
      { en: "sport", vi: "thể thao", example: "Football is my favourite sport." },
      { en: "enjoy", vi: "thích, tận hưởng", example: "I enjoy cooking." },
    ],
    patterns: [
      { pattern: "In my free time, I ___.", vi: "Lúc rảnh, mình ___.", examples: ["In my free time, I play the guitar."] },
      { pattern: "I like + V-ing.", vi: "Mình thích làm gì đó (động từ thêm -ing).", examples: ["I like dancing.", "I like reading."] },
      { pattern: "I want to try ___.", vi: "Mình muốn thử ___.", examples: ["I want to try yoga."] },
    ],
    speaking: { topicSlug: "hobbies", questionCodes: ["GENERAL_HOBBIES_B_001", "GENERAL_HOBBIES_B_003", "GENERAL_HOBBIES_B_005"] },
    pronunciation: { topicSlug: "hobbies", words: ["weekend", "music", "enjoy"] },
  }),
];

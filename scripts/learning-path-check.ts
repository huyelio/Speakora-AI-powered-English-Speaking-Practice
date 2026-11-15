// Checks the learning-path catalog against the live database: npm run learning-path:check
// Read-only. Reports catalog rule violations, speaking questions that are missing, inactive or in another topic,
// pronunciation topics without vocabulary, grammar lessons that are not PUBLISHED, and role-play scenarios that do not
// exist. Exits 1 on any problem.
import { createClient } from "@supabase/supabase-js";
import { findConversationScenario } from "../src/modules/conversation/scenario";
import { catalogUnits, catalogVersion } from "../src/modules/learning-path/catalog";
import { validateCatalog } from "../src/modules/learning-path/catalog/validate";
import { grammarSlugs } from "../src/modules/learning-path/snapshot";

type QuestionRow = { code: string; status: string; topics: { slug: string; is_active: boolean } | null; practice_modes: { code: string } | null };

async function main() {
  const url = process.env.PROJECT_URL?.trim();
  const secretKey = process.env.SECRET_KEY?.trim();
  if (!url || !secretKey) throw new Error("PROJECT_URL and SECRET_KEY are required in .env.");
  const db = createClient(url, secretKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const problems = validateCatalog(catalogUnits).map(({ unitId, problem }) => `${unitId}: ${problem}`);

  const speaking = catalogUnits.flatMap((unit) => unit.activities.flatMap((activity) => activity.type === "SPEAKING" ? [{ unit, activity }] : []));
  const codes = speaking.flatMap(({ activity }) => activity.source.questionCodes);
  const { data: questions, error } = await db.from("questions").select("code,status,topics(slug,is_active),practice_modes(code)").in("code", codes);
  if (error) throw new Error(`questions: ${error.message}`);
  const byCode = new Map(((questions ?? []) as unknown as QuestionRow[]).map((row) => [row.code, row]));
  for (const { unit, activity } of speaking) {
    for (const code of activity.source.questionCodes) {
      const row = byCode.get(code);
      if (!row) problems.push(`${unit.id}: question ${code} is not in the bank`);
      else if (row.status !== "ACTIVE" || row.practice_modes?.code !== "GENERAL" || row.topics?.slug !== activity.source.topicSlug || !row.topics?.is_active) {
        problems.push(`${unit.id}: question ${code} is not an ACTIVE General question of active topic ${activity.source.topicSlug}`);
      }
    }
  }

  const pronunciationSlugs = [...new Set(catalogUnits.flatMap((unit) => unit.activities.flatMap((activity) => activity.type === "PRONUNCIATION" ? [activity.source.topicSlug] : [])))];
  for (const slug of pronunciationSlugs) {
    // Slugs repeat across modes (IELTS has a daily-routine topic too); vocabulary hangs off the GENERAL one.
    const { data: topic } = await db.from("topics").select("id,practice_modes!inner(code)")
      .eq("slug", slug).eq("is_active", true).eq("practice_modes.code", "GENERAL").maybeSingle();
    const { count } = topic ? await db.from("vocabulary_items").select("id", { count: "exact", head: true }).eq("topic_id", topic.id) : { count: 0 };
    if (!count) problems.push(`pronunciation topic ${slug} has no vocabulary items, so its link would open an empty page`);
  }

  const slugs = grammarSlugs(catalogUnits);
  const { data: lessons, error: lessonError } = await db.from("grammar_items").select("slug,status").in("slug", slugs);
  if (lessonError) throw new Error(`grammar_items: ${lessonError.message}`);
  const lessonStatus = new Map(((lessons ?? []) as { slug: string; status: string }[]).map((row) => [row.slug, row.status]));
  for (const slug of slugs) {
    const status = lessonStatus.get(slug);
    if (status !== "PUBLISHED") problems.push(`grammar lesson ${slug} is ${status ? status.toLowerCase() : "missing"}; run npm run grammar:seed -- --publish or publish it in /admin/grammar`);
  }

  for (const activity of catalogUnits.flatMap((unit) => unit.activities)) {
    if (activity.type === "ROLEPLAY" && !findConversationScenario(activity.source.scenarioKey)) problems.push(`${activity.id}: scenario ${activity.source.scenarioKey} does not exist`);
  }

  console.log(`Learning path catalog ${catalogVersion}: ${catalogUnits.length} unit(s), ${codes.length} speaking question(s).`);
  if (problems.length) {
    console.error(problems.map((problem) => `- ${problem}`).join("\n"));
    process.exitCode = 1;
  } else {
    console.log("All catalog references resolve.");
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

// Seeds a demo learner part-way through the learning path, for screenshots, the demo and the e2e test:
//   npm run learning-path:seed-demo -- --password <p> [--email demo.learningpath@speakora.local] [--reset] [--fresh]
// Default: Bước 1 completed (VOCAB + GRAMMAR acknowledged, one assessed speaking session synced, feedback tagged GRAMMAR)
// and Bước 2 in progress (VOCAB acknowledged). --fresh creates an onboarded learner with no roadmap (setup screen).
// --reset deletes ONLY the user with that email (and their sessions and seeded audio) before recreating it.
// Needs the learning-path migration and GENERAL_SOCIAL_SITUATIONS_B_006..008 in the bank (npm run learning-path:check).
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import ffmpegPath from "ffmpeg-static";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { GeneralAssessmentOutput } from "../src/modules/assessment/general-schema";
import { catalogUnits, catalogVersion } from "../src/modules/learning-path/catalog";
import { selectRoadmapUnits } from "../src/modules/learning-path/select-units";
import { itemFromDb, toSnapshot } from "../src/modules/grammar/types";
import { buildStepSnapshots, grammarAvailable, grammarSlugs } from "../src/modules/learning-path/snapshot";
import { findUserIdByEmail } from "./admin-grant";

export const defaultDemoEmail = "demo.learningpath@speakora.local";
const audioBucket = "speaking-answers";

export function parseArgs(argv: string[]): { email: string; password: string; reset: boolean; fresh: boolean } | null {
  const value = (flag: string) => {
    const index = argv.indexOf(flag);
    return index >= 0 ? argv[index + 1]?.trim() : undefined;
  };
  const email = (value("--email") ?? defaultDemoEmail).toLowerCase();
  const password = value("--password");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password || password.length < 8 || password.startsWith("--")) return null;
  return { email, password, reset: argv.includes("--reset"), fresh: argv.includes("--fresh") };
}

/** A valid General assessment (it passes `parseGeneralAssessmentOutput`), tagged so the overview shows a review. */
export function demoAssessment(): GeneralAssessmentOutput {
  const criterion = (summary: string) => ({ summary, example: null });
  return {
    overall_feedback: "You greeted people clearly and kept your answers short and polite. Next, add one more detail to each answer.",
    criteria: {
      fluency_coherence: criterion("You spoke without long pauses and your ideas were easy to follow."),
      lexical_resource: criterion("You used common greeting words correctly."),
      grammatical_range_accuracy: criterion("Most sentences were correct; check the verb after 'I'm'."),
    },
    strengths: ["Clear greetings", "Polite questions"],
    improvements: ["Use full sentences such as 'I'm fine, thank you.'"],
    next_steps: ["Review the sentence patterns of this step, then speak again."],
    useful_phrase: "Nice to meet you. How are you today?",
    recommendation_tags: ["GRAMMAR", "SOCIAL_SITUATIONS"],
  };
}

/** One second of silent Opus in WebM, a type the speaking-answers bucket accepts, so each answer has playable audio. */
export function silentWebm(): Buffer {
  if (!ffmpegPath) throw new Error("FFmpeg binary is unavailable.");
  return execFileSync(ffmpegPath, [
    "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=mono", "-t", "1", "-c:a", "libopus", "-f", "webm", "pipe:1",
  ]);
}

const demoTranscripts = [
  "Hello! I usually say hi, smile and ask their name. Then I say nice to meet you.",
  "I like to talk about food and music with new people. It is easy and fun.",
  "Good morning! I'm Minh, your new neighbour. How are you today? I'm fine, thanks.",
];

function check<T>(result: { data: T; error: { message: string } | null }, step: string): T {
  if (result.error) throw new Error(`${step}: ${result.error.message}`);
  return result.data;
}

async function removeUser(db: SupabaseClient, userId: string) {
  const sessions = check(await db.from("practice_sessions").select("id").eq("user_id", userId), "list sessions") as { id: string }[];
  const prefix = `learning-path-demo/${userId}`;
  const objects = check(await db.storage.from(audioBucket).list(prefix, { limit: 100 }), "list audio") ?? [];
  if (objects.length) check(await db.storage.from(audioBucket).remove(objects.map((object) => `${prefix}/${object.name}`)), "remove audio");
  // practice_sessions.user_id is "on delete set null", which the owner check forbids, so sessions go first.
  if (sessions.length) check(await db.from("practice_sessions").delete().in("id", sessions.map((session) => session.id)), "delete sessions");
  const { error } = await db.auth.admin.deleteUser(userId);
  if (error) throw new Error(`delete user: ${error.message}`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args) {
    console.log("Usage: npm run learning-path:seed-demo -- --password <at least 8 chars> [--email <email>] [--reset] [--fresh]");
    process.exitCode = 1;
    return;
  }
  const url = process.env.PROJECT_URL?.trim();
  const secretKey = process.env.SECRET_KEY?.trim();
  if (!url || !secretKey) throw new Error("PROJECT_URL and SECRET_KEY are required in .env.");
  const db = createClient(url, secretKey, { auth: { autoRefreshToken: false, persistSession: false } });

  const existing = await findUserIdByEmail(args.email, async (page, perPage) => {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage });
    if (error) throw new Error(`auth.listUsers: ${error.message}`);
    return data;
  });
  if (existing && !args.reset) throw new Error(`${args.email} already exists. Re-run with --reset to delete and recreate only that user.`);
  if (existing) await removeUser(db, existing);

  const created = await db.auth.admin.createUser({ email: args.email, password: args.password, email_confirm: true });
  if (created.error || !created.data.user) throw new Error(`create user: ${created.error?.message}`);
  const userId = created.data.user.id;

  const topic = check(await db.from("topics").select("id,practice_modes!inner(code)").eq("slug", "social-situations").eq("practice_modes.code", "GENERAL").single(), "topic") as { id: string };
  check(await db.from("profiles").upsert({
    user_id: userId, display_name: args.fresh ? "Học viên mới" : "Minh Demo", level: "BEGINNER", learning_purpose: "Giao tiếp",
    learning_purposes: ["Giao tiếp"], timezone: "Asia/Ho_Chi_Minh", current_level: "A1", level_source: "SELF_REPORTED",
    preferred_topics: [topic.id], onboarding_completed_at: new Date().toISOString(), updated_at: new Date().toISOString(),
  }, { onConflict: "user_id" }), "profile");
  check(await db.from("learning_goals").upsert({ user_id: userId, daily_answer_target: 5, daily_goal_minutes: 15 }, { onConflict: "user_id" }), "learning goals");
  if (args.fresh) {
    console.log(`Created ${args.email} (onboarded, no roadmap).`);
    return;
  }

  // Same selection, snapshots and RPC as the confirm API, so the seeded roadmap is exactly what a learner would get.
  // Grammar lessons must be PUBLISHED first (npm run grammar:seed -- --publish).
  const lessonRows = check(await db.from("grammar_items").select("*").in("slug", grammarSlugs(catalogUnits)).eq("status", "PUBLISHED"), "grammar lessons") as Record<string, unknown>[];
  const lessons = new Map(lessonRows.map((row) => { const lesson = toSnapshot(itemFromDb(row)); return [lesson.slug, lesson] as const; }));
  const selection = selectRoadmapUnits(catalogUnits, { goalCode: "DAILY_COMMUNICATION", contentLevel: "A1" }, () => true, (unit) => grammarAvailable(unit, lessons));
  if (selection.state !== "READY") throw new Error("The catalog has no A1 roadmap. Run npm run grammar:seed -- --publish first.");
  const confirmed = check(await db.rpc("confirm_learner_roadmap", {
    p_user_id: userId, p_request_id: randomUUID(), p_request_hash: "seed", p_goal_code: "DAILY_COMMUNICATION", p_content_level: "A1",
    p_minutes: 15, p_catalog_version: catalogVersion, p_expected_revision: null,
    p_steps: buildStepSnapshots(selection.units, lessons),
  }), "confirm roadmap") as { roadmap_id: string };
  const steps = check(await db.from("learner_roadmap_steps").select("id,unit_id").eq("roadmap_id", confirmed.roadmap_id), "steps") as { id: string; unit_id: string }[];
  const stepId = (unitId: string) => steps.find((step) => step.unit_id === unitId)!.id;

  check(await db.from("roadmap_activity_progress").insert(["A1_GREETINGS_VOCAB", "A1_GREETINGS_GRAMMAR", "A1_INTRO_VOCAB"].map((activityId) => ({
    user_id: userId, activity_id: activityId, activity_type: activityId.endsWith("VOCAB") ? "VOCAB" : "GRAMMAR_TIP",
    activity_version: catalogUnits.flatMap((unit) => unit.activities).find((activity) => activity.id === activityId)!.version,
    completion_source: "ACKNOWLEDGED", completed_at: new Date(Date.now() - 86_400_000).toISOString(),
  }))), "acknowledgements");

  const launch = (check(await db.rpc("create_roadmap_practice_session", {
    p_user_id: userId, p_roadmap_id: confirmed.roadmap_id, p_step_id: stepId("UNIT_A1_GREETINGS"), p_activity_id: "A1_GREETINGS_SPEAKING",
    p_request_id: randomUUID(), p_request_hash: "seed", p_repeat: false,
  }), "launch speaking") as { session_id: string }[])[0];
  const sessionId = launch.session_id;

  // What the worker leaves after a real session: an uploaded, transcribed answer per question and a General assessment.
  const questions = check(await db.from("session_questions").select("id,sequence_no").eq("session_id", sessionId).order("sequence_no"), "session questions") as { id: string; sequence_no: number }[];
  const audio = silentWebm();
  for (const question of questions) {
    const storagePath = `learning-path-demo/${userId}/${question.id}.webm`;
    check(await db.storage.from(audioBucket).upload(storagePath, audio, { contentType: "audio/webm", upsert: true }), "upload audio");
    const answer = check(await db.from("user_answers").insert({
      session_question_id: question.id, status: "TRANSCRIBED", storage_bucket: audioBucket, storage_path: storagePath,
      mime_type: "audio/webm", duration_ms: 1000, size_bytes: audio.length, idempotency_key: randomUUID(),
    }).select("id").single(), "answer") as { id: string };
    check(await db.from("transcripts").insert({
      answer_id: answer.id, text: demoTranscripts[(question.sequence_no - 1) % demoTranscripts.length], provider: "seed", model: "seed",
    }), "transcript");
  }
  const output = demoAssessment();
  check(await db.from("session_assessments").insert({
    session_id: sessionId, assessment_mode: "GENERAL", estimated_band: null, overall_feedback: output.overall_feedback,
    strengths: output.strengths, improvements: output.improvements, next_steps: output.next_steps,
    provider: "seed", model: "seed", prompt_version: "general-session-v1", raw_output: output,
  }), "assessment");
  const completedAt = new Date(Date.now() - 86_000_000).toISOString();
  check(await db.from("practice_sessions").update({ status: "COMPLETED", completed_at: completedAt }).eq("id", sessionId), "complete session");
  // The sync also grants the speaking task's XP and, since step 1 is now complete, its step bonus.
  const synced = check(await db.rpc("sync_roadmap_completions", { p_user_id: userId }), "sync") as { updated: number };

  console.log(`Created ${args.email}: roadmap ${confirmed.roadmap_id}, graded session ${sessionId}, ${synced.updated} speaking completion(s).`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}

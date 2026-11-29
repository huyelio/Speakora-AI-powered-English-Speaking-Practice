import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { catalogUnits } from "../src/modules/learning-path/catalog";

/**
 * Demo flow of spec §11, up to the bound speaking launch (recording and AI grading are covered by the worker tests),
 * then the seeded learner whose speaking session is already graded. Prepare the two accounts first:
 *   npm run learning-path:seed-demo -- --email $E2E_FRESH_EMAIL --password $E2E_PASSWORD --reset --fresh
 *   npm run learning-path:seed-demo -- --email $E2E_DEMO_EMAIL  --password $E2E_PASSWORD --reset
 * The fresh account is consumed by a run (it ends with a roadmap), so re-seed it with --reset before the next run.
 * The pronunciation review test also needs PROJECT_URL and SECRET_KEY (it completes the pronunciation session in the
 * database, since a browser test cannot record speech) and consumes the demo account's review, so re-seed it too.
 */
const freshEmail = process.env.E2E_FRESH_EMAIL;
const demoEmail = process.env.E2E_DEMO_EMAIL;
const password = process.env.E2E_PASSWORD;

test.skip(!freshEmail || !demoEmail || !password, "Set E2E_FRESH_EMAIL, E2E_DEMO_EMAIL and E2E_PASSWORD (see the header comment).");
// A dev server compiles each page on its first visit and every page reads a remote Supabase project.
test.describe.configure({ timeout: 180_000 });

async function signIn(page: Page, email: string) {
  await page.goto("/auth/sign-in?next=/learning-path");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password!);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => url.pathname === "/learning-path");
}

test("a new learner creates the A1 path, learns step 1 and opens its bound speaking session", async ({ page }) => {
  // Without speech synthesis every vocabulary question is a meaning question. An init script only applies to a new
  // document, so it is added before the first page load (later moves are client-side navigations).
  await page.addInitScript(() => { delete (window as { speechSynthesis?: unknown }).speechSynthesis; });
  await signIn(page, freshEmail!);

  // TC-01: no roadmap yet, so the setup screen shows with profile defaults.
  await expect(page.getByRole("heading", { name: "Thiết lập lộ trình" })).toBeVisible();
  await page.getByLabel("Giao tiếp hằng ngày").check();
  await page.getByLabel("Mức nội dung").selectOption("A1");
  await page.getByLabel("15 phút").check();

  // TC-02: the preview lists real steps in order, without saving anything.
  await page.getByRole("button", { name: "Xem lộ trình đề xuất" }).click();
  const preview = page.locator(".lp-preview-steps li");
  // The preview reads the banks and generates steps, which takes a while on a cold dev server.
  await expect(preview.first()).toBeVisible({ timeout: 30_000 });
  // The 6 written A1 steps, then one generated step per goal topic they do not cover (2026-11-21).
  await expect(preview).toHaveCount(9);
  await expect(preview.first()).toContainText("Chào hỏi cơ bản");

  // TC-04: a double click still creates one roadmap.
  await page.getByRole("button", { name: "Tạo lộ trình" }).dblclick();
  const today = page.locator(".lp-today-card");
  // Confirming generates and snapshots every step, which can take several seconds against a remote project.
  await expect(today).toContainText("Bước 1: Chào hỏi cơ bản", { timeout: 30_000 });
  // The road ends with a decorative finish flag that is not a step.
  await expect(page.locator(".lp-step:not(.lp-finish)")).toHaveCount(9);
  await expect(page.locator(".lp-progress-label")).toHaveText("Đã xong 0/9 bước");

  // TC-06: another step can be opened without changing progress.
  await page.locator(".lp-step a").nth(2).click();
  await expect(page.getByRole("heading", { level: 1, name: "Nói về gia đình" })).toBeVisible();
  await page.goto("/learning-path");

  // TC-05: vocabulary is done after a passed practice, the grammar lesson by acknowledging; the step stays in
  // progress until speaking is graded.
  await today.locator(".a5-btn").click();
  await expect(page.getByRole("heading", { level: 1, name: "Chào hỏi cơ bản" })).toBeVisible();
  const vocab = page.locator("#A1_GREETINGS_VOCAB");
  const words = catalogUnits[0].activities.find((activity) => activity.type === "VOCAB")!.preview.words;
  await vocab.getByRole("button", { name: /Luyện \d+ từ này/ }).click();
  const prompt = vocab.locator(".lp-quiz-prompt");
  for (let answered = 0; answered < words.length; answered += 1) {
    const meaning = (await prompt.innerText()).trim();
    const word = words.find((entry) => entry.vi === meaning)!;
    await vocab.getByRole("button", { name: word.en, exact: true }).click();
    // A right answer moves on by itself after a moment; wait for the next question before answering it.
    if (answered < words.length - 1) await expect(prompt).not.toHaveText(meaning);
  }
  // Each finished task is celebrated with its XP; the overlay moves on to the next task.
  const reward = page.getByRole("dialog");
  await expect(reward).toContainText("Xong: Học từ vựng!", { timeout: 15_000 });
  await expect(reward.getByLabel("+10 XP")).toBeVisible();
  await reward.getByRole("button", { name: "Tiếp: Học bài ngữ pháp" }).click();
  await expect(page.locator("#A1_GREETINGS_VOCAB-tab")).toContainText("Xong");
  // The step shows the library lesson snapshotted at confirm (needs npm run grammar:seed -- --publish).
  await expect(page.locator("#A1_GREETINGS_GRAMMAR .grammar-lesson")).toBeVisible();
  await page.locator("#A1_GREETINGS_GRAMMAR").getByRole("button", { name: "Mình đã học xong" }).click();
  await expect(reward.getByLabel("+10 XP")).toBeVisible();
  await reward.getByRole("button", { name: "Tiếp: Luyện nói" }).click();
  await expect(page.locator("#A1_GREETINGS_GRAMMAR-tab")).toContainText("Xong");
  await expect(page.locator(".lp-side-head .lp-step-no")).toContainText("Đang học");
  await expect(page.locator("#A1_GREETINGS_SPEAKING")).toContainText("Bạn sẽ trả lời 3 câu");

  // The speaking button opens the session the server bound to this activity.
  await page.locator("#A1_GREETINGS_SPEAKING").getByRole("button", { name: "Luyện nói" }).click();
  await page.waitForURL(/\/practice\/[0-9a-f-]{36}$/);
  const sessionUrl = page.url();

  // Back on the path: speaking is in progress (not done), and continuing reuses the same session.
  await page.goto("/learning-path");
  // Today's plan offers to continue the bound session (the plan card has no separate "Đang làm dở" state).
  await today.getByRole("link", { name: "Tiếp tục luyện nói" }).click();
  await page.locator("#A1_GREETINGS_SPEAKING").getByRole("button", { name: "Tiếp tục luyện nói" }).click();
  await page.waitForURL(sessionUrl);
});

test("the seeded learner sees step 1 completed, the feedback and a review suggestion", async ({ page }) => {
  await signIn(page, demoEmail!);

  await expect(page.locator(".lp-progress-label")).toHaveText("Đã xong 1/6 bước");
  await expect(page.locator(".lp-step").first()).toContainText("Hoàn thành bước học");
  const today = page.locator(".lp-today-card");
  await expect(today).toContainText("Bước 2: Giới thiệu bản thân");

  // TC-12: a grammar correction in both graded sessions is a recurring weakness, so today's plan starts with a
  // review of Bước 1's grammar lesson (a planned review replaces the separate review note).
  await expect(today.getByRole("link", { name: "Ôn lại: học bài ngữ pháp" })).toHaveAttribute("href", /#A1_GREETINGS_GRAMMAR$/);
  await expect(today.getByRole("link", { name: "Ôn lại ngay" })).toBeVisible();
  await expect(page.getByText(/Đạt A1|Thông thạo/)).toHaveCount(0);

  await page.locator(".lp-step a").first().click();
  // A finished step points at the next one; open the speaking task's tab.
  await expect(page.getByRole("link", { name: "Sang Bước 2: Giới thiệu bản thân" })).toBeVisible();
  await page.locator("#A1_GREETINGS_SPEAKING-tab").click();
  await expect(page.locator("#A1_GREETINGS_SPEAKING")).toContainText("Đã có phản hồi");
  await page.locator("#A1_GREETINGS_SPEAKING").getByRole("link", { name: "Xem phản hồi" }).click();
  await page.waitForURL(/\/practice\/[0-9a-f-]{36}$/);
  // The player polls the session status every 3 s before it loads the result.
  await expect(page.getByRole("link", { name: "Quay lại lộ trình" })).toBeVisible({ timeout: 20_000 });
});

test("a recurring pronunciation weakness suggests practising the weak words, and the finished practice is recorded", async ({ page }) => {
  test.skip(!process.env.PROJECT_URL || !process.env.SECRET_KEY, "Needs PROJECT_URL and SECRET_KEY to finish the pronunciation session.");
  const db = createClient(process.env.PROJECT_URL!, process.env.SECRET_KEY!, { auth: { persistSession: false } });
  await signIn(page, demoEmail!);

  // Bước 3's graded session and the earlier one both have weak spoken words: a pronunciation review on Bước 3.
  await page.locator(".lp-step a").nth(2).click();
  await expect(page.getByRole("heading", { level: 1, name: "Nói về gia đình" })).toBeVisible();
  const box = page.locator(".lp-extras .lp-review-box");
  await expect(box).toContainText("Ôn phát âm theo bài nói");
  await expect(box).toContainText("sibling, relative");
  const stepUrl = page.url();

  // The words are in the topic's word bank, so a word pronunciation session opens for them.
  await box.getByRole("button", { name: "Luyện các từ này" }).click();
  await page.waitForURL(/\/pronunciation\/[0-9a-f-]{36}$/);
  const pronunciationSessionId = page.url().split("/").pop()!;
  const items = await db.from("pronunciation_session_items").select("snapshot").eq("session_id", pronunciationSessionId);
  expect((items.data ?? []).map((item) => (item.snapshot as { word: string }).word).sort()).toEqual(["relative", "sibling"]);

  // A second click resumes the same session instead of creating another.
  await page.goto(stepUrl);
  await page.locator(".lp-extras .lp-review-box").getByRole("button", { name: "Luyện các từ này" }).click();
  await page.waitForURL(new RegExp(`/pronunciation/${pronunciationSessionId}$`));

  // Recording is not possible here: finish the session in the database, then the step page's sync records the review.
  const finished = await db.from("pronunciation_sessions").update({ status: "COMPLETED", completed_at: new Date().toISOString() }).eq("id", pronunciationSessionId);
  expect(finished.error).toBeNull();
  await page.goto(stepUrl);
  await expect.poll(async () => {
    const { data } = await db.from("roadmap_review_completions").select("completion_source,review_pronunciation_session_id").eq("review_pronunciation_session_id", pronunciationSessionId);
    return data ?? [];
  }, { timeout: 20_000 }).toEqual([{ completion_source: "PRONUNCIATION_SESSION", review_pronunciation_session_id: pronunciationSessionId }]);
  await page.reload();
  await expect(page.locator(".lp-extras .lp-review-box")).toHaveCount(0);
});

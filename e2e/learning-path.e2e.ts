import { expect, test, type Page } from "@playwright/test";
import { catalogUnits } from "../src/modules/learning-path/catalog";

/**
 * Demo flow of spec §11, up to the bound speaking launch (recording and AI grading are covered by the worker tests),
 * then the seeded learner whose speaking session is already graded. Prepare the two accounts first:
 *   npm run learning-path:seed-demo -- --email $E2E_FRESH_EMAIL --password $E2E_PASSWORD --reset --fresh
 *   npm run learning-path:seed-demo -- --email $E2E_DEMO_EMAIL  --password $E2E_PASSWORD --reset
 * The fresh account is consumed by a run (it ends with a roadmap), so re-seed it with --reset before the next run.
 */
const freshEmail = process.env.E2E_FRESH_EMAIL;
const demoEmail = process.env.E2E_DEMO_EMAIL;
const password = process.env.E2E_PASSWORD;

test.skip(!freshEmail || !demoEmail || !password, "Set E2E_FRESH_EMAIL, E2E_DEMO_EMAIL and E2E_PASSWORD (see the header comment).");

async function signIn(page: Page, email: string) {
  await page.goto("/auth/sign-in?next=/learning-path");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password!);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => url.pathname === "/learning-path");
}

test("a new learner creates the A1 path, learns step 1 and opens its bound speaking session", async ({ page }) => {
  await signIn(page, freshEmail!);

  // TC-01: no roadmap yet, so the setup screen shows with profile defaults.
  await expect(page.getByRole("heading", { name: "Thiết lập lộ trình" })).toBeVisible();
  await page.getByLabel("Giao tiếp hằng ngày").check();
  await page.getByLabel("Mức nội dung").selectOption("A1");
  await page.getByLabel("15 phút").check();

  // TC-02: the preview lists real steps in order, without saving anything.
  await page.getByRole("button", { name: "Xem lộ trình đề xuất" }).click();
  const preview = page.locator(".lp-preview-steps li");
  await expect(preview).toHaveCount(6);
  await expect(preview.first()).toContainText("Chào hỏi cơ bản");

  // TC-04: a double click still creates one roadmap.
  await page.getByRole("button", { name: "Tạo lộ trình" }).dblclick();
  const today = page.locator(".lp-today-card");
  await expect(today).toContainText("Bước 1: Chào hỏi cơ bản");
  await expect(page.locator(".lp-step")).toHaveCount(6);
  await expect(page.locator(".lp-progress-label")).toHaveText("Đã xong 0/6 bước");

  // TC-06: another step can be opened without changing progress.
  await page.locator(".lp-step a").nth(2).click();
  await expect(page.getByRole("heading", { level: 1, name: "Nói về gia đình" })).toBeVisible();
  await page.goto("/learning-path");

  // TC-05: vocabulary is done after a passed practice, the grammar lesson by acknowledging; the step stays in
  // progress until speaking is graded. Without speech synthesis every question is a meaning question.
  await page.addInitScript(() => { delete (window as { speechSynthesis?: unknown }).speechSynthesis; });
  await today.locator(".a5-btn").click();
  await expect(page.getByRole("heading", { level: 1, name: "Chào hỏi cơ bản" })).toBeVisible();
  const vocab = page.locator("#A1_GREETINGS_VOCAB");
  const words = catalogUnits[0].activities.find((activity) => activity.type === "VOCAB")!.preview.words;
  await vocab.getByRole("button", { name: /Luyện \d+ từ này/ }).click();
  for (let answered = 0; answered < words.length; answered += 1) {
    const meaning = (await vocab.locator(".lp-quiz-prompt").innerText()).trim();
    const word = words.find((entry) => entry.vi === meaning)!;
    await vocab.getByRole("button", { name: word.en, exact: true }).click();
  }
  // Each finished task is celebrated with its XP; the overlay moves on to the next task.
  const reward = page.getByRole("dialog");
  await expect(reward).toContainText("Xong: Học từ vựng!");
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
  await expect(today).toContainText("Đang làm dở");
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

  // TC-12: the GRAMMAR tag of the graded session suggests the step's grammar lesson.
  await expect(today.locator(".lp-review-note")).toContainText("học bài ngữ pháp của Bước 1");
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

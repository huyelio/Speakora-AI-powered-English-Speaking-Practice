// Drives the app through docs/demo/kich-ban-quay-demo.md, records the screen, system audio and microphone,
// then renders demo-video/out/demo.mp4 with the edge-tts narration.
//
//   npm run demo:video                 record for real (you speak at each 🎙 and press the app's stop button)
//   npm run demo:video -- --test       dry run: fake microphone, no recording, no render
//   npm run demo:video -- --test --from conversation   resume a dry run with the last account
//
// Env: DEMO_BASE_URL (default http://localhost:3000), DEMO_VOICE (default vi-VN-HoaiMyNeural), DEMO_NAME, FFMPEG, PYTHON.
import { spawn, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { render } from "./render.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const work = path.join(root, "demo-video");
const args = process.argv.slice(2);
const TEST = args.includes("--test");
const FROM = args.includes("--from") ? args[args.indexOf("--from") + 1] : null;
const BASE = process.env.DEMO_BASE_URL ?? "http://localhost:3000";
const VOICE = process.env.DEMO_VOICE ?? "vi-VN-HoaiMyNeural";
const NAME = process.env.DEMO_NAME ?? "Minh Anh";
const FFMPEG = process.env.FFMPEG ?? "ffmpeg";
const PYTHON = process.env.PYTHON ?? "python";
const FFPLAY = process.env.FFPLAY ?? "ffplay";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
for (const dir of ["tts", "raw", "out", "debug"]) mkdirSync(path.join(work, dir), { recursive: true });

// ── Narration ────────────────────────────────────────────────────────────────
function loadNarration() {
  const text = readFileSync(path.join(root, "docs/demo/kich-ban-quay-demo.md"), "utf8");
  const lines = new Map();
  for (const match of text.matchAll(/<!-- say:([\w-]+) -->\s*\r?\n>\s*(.+)/g)) lines.set(match[1], match[2].trim());
  return lines;
}

function duration(file) {
  return Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString().trim());
}

function buildNarration() {
  const clips = new Map();
  for (const [id, text] of loadNarration()) {
    const hash = createHash("sha1").update(`${VOICE}\n${text}`).digest("hex").slice(0, 10);
    const file = path.join(work, "tts", `${id}-${hash}.mp3`);
    if (!existsSync(file)) {
      console.log(`  tts ${id}`);
      execFileSync(PYTHON, ["-m", "edge_tts", "--voice", VOICE, "--rate", "+5%", "--text", text, "--write-media", file]);
    }
    clips.set(id, { file, seconds: duration(file) });
  }
  return clips;
}

function buildTestAnswer() {
  const file = path.join(work, "tts", "test-answer.wav");
  if (!existsSync(file)) {
    const mp3 = path.join(work, "tts", "test-answer.mp3");
    const text = "I usually spend my weekends with my family. We often go to the park, cook together and watch movies. I think it is a great way to relax after a busy week.";
    execFileSync(PYTHON, ["-m", "edge_tts", "--voice", "en-US-JennyNeural", "--text", text, "--write-media", mp3]);
    execFileSync(FFMPEG, ["-y", "-loglevel", "error", "-i", mp3, "-ar", "48000", "-ac", "1", file]);
  }
  return file;
}

// ── Timeline ─────────────────────────────────────────────────────────────────
const timeline = { videoStart: 0, systemStart: 0, micStart: 0, says: [], cuts: [], speaks: [] };
let narration;
let narrationFreeAt = 0;

/** Narrates line `id`; resolves when it has been spoken. Actions may run meanwhile if the promise is not awaited. */
async function say(id) {
  const clip = narration.get(id);
  if (!clip) throw new Error(`No narration "${id}" in the script`);
  const wait = narrationFreeAt - Date.now();
  if (wait > 0) await sleep(wait);
  timeline.says.push({ id, file: clip.file, at: Date.now() });
  console.log(`  🗣  ${id}`);
  // Played out loud while recording, so you hear it and the system-audio track records it.
  if (!TEST) spawn(FFPLAY, ["-nodisp", "-autoexit", "-loglevel", "quiet", clip.file], { stdio: "ignore" })
    .on("error", () => console.error(`  ! Không phát được giọng đọc (cần ${FFPLAY})`));
  narrationFreeAt = Date.now() + clip.seconds * 1000 + 350;
  await sleep(clip.seconds * 1000 + 350);
}

/** Removes from the video everything that happens inside `work` (waiting for the AI, page loads). */
async function cut(work) {
  const cutStart = Date.now();
  try { return await work(); } finally { timeline.cuts.push({ from: cutStart, to: Date.now() }); }
}

// ── Browser helpers ──────────────────────────────────────────────────────────
let page;

async function move(locator) {
  await locator.waitFor({ state: "visible", timeout: 60_000 });
  // Smooth-scroll only when off screen; animated buttons never count as "stable" for scrollIntoViewIfNeeded.
  const scrolled = await locator.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    if (rect.top >= 80 && rect.bottom <= innerHeight - 40) return false;
    element.scrollIntoView({ block: "center", behavior: "smooth" });
    return true;
  });
  if (scrolled) await sleep(700);
  const box = await locator.boundingBox();
  if (box) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 18 });
  await sleep(180);
}

async function click(locator) {
  await move(locator);
  await locator.click({ timeout: 5000 }).catch(() => locator.click({ force: true }));
  await sleep(400);
}

async function type(locator, text) {
  await click(locator);
  await locator.pressSequentially(text, { delay: 55 });
}

async function scroll(pixels, steps = 12) {
  for (let i = 0; i < steps; i++) { await page.mouse.wheel(0, pixels / steps); await sleep(60); }
}

const button = (name) => page.getByRole("button", { name, exact: false }).first();
const link = (name) => page.getByRole("link", { name, exact: false }).first();

/**
 * One 🎙 turn. The script presses the app's record button, shows a banner and waits for you to speak and press the
 * app's stop button (`done` becomes visible). In --test the fake microphone plays and the script presses stop itself.
 */
async function speak({ start, stop, done, seconds = 6 }) {
  await click(start);
  const from = Date.now();
  await page.evaluate(() => {
    const banner = document.createElement("div");
    banner.id = "__demo-speak";
    banner.textContent = "🎙 Đến lượt bạn nói";
    banner.style.cssText = "position:fixed;top:22px;left:50%;transform:translateX(-50%);z-index:2147483646;padding:12px 26px;border-radius:999px;background:#c0392b;color:#fff;font:700 20px system-ui;box-shadow:0 6px 24px #0004;pointer-events:none";
    document.body.appendChild(banner);
  });
  console.log("  🎙  Nói đi, nói xong bấm nút dừng ghi âm trên màn hình…");
  if (TEST) { await sleep(seconds * 1000); await click(stop); }
  await (typeof done === "function" ? done() : done.waitFor({ state: "visible", timeout: 5 * 60_000 }));
  await page.evaluate(() => document.getElementById("__demo-speak")?.remove());
  timeline.speaks.push({ from, to: Date.now() });
}

/** Answers the current question of a practice session (onboarding check, topic, IELTS). */
async function answerPracticeQuestion() {
  const start = page.getByRole("button", { name: "Bắt đầu ghi âm" });
  await start.waitFor({ timeout: 60_000 });
  await page.getByText("Đang đọc câu hỏi").first().waitFor({ state: "hidden", timeout: 60_000 }).catch(() => {});
  await sleep(500);
  await speak({ start, stop: page.getByRole("button", { name: "Dừng ghi âm" }), done: button("Gửi câu trả lời") });
  await click(button("Gửi câu trả lời"));
}

async function cursorOverlay() {
  await page.addInitScript(() => {
    const install = () => {
      if (document.getElementById("__demo-cursor")) return;
      if (window.speechSynthesis) {
        const speakNow = window.speechSynthesis.speak.bind(window.speechSynthesis);
        window.speechSynthesis.speak = (utterance) => { window.__demoSpoken = utterance.text; speakNow(utterance); };
      }
      const style = document.createElement("style");
      style.textContent = "nextjs-portal{display:none!important}";
      document.head.appendChild(style);
      const dot = document.createElement("div");
      dot.id = "__demo-cursor";
      dot.style.cssText = "position:fixed;left:-50px;top:-50px;width:24px;height:24px;margin:-12px 0 0 -12px;border-radius:50%;background:rgba(255,255,255,.6);border:2px solid #2b1d14;box-shadow:0 2px 8px #0003;z-index:2147483647;pointer-events:none;transition:transform .12s";
      document.documentElement.appendChild(dot);
      addEventListener("mousemove", (event) => { dot.style.left = `${event.clientX}px`; dot.style.top = `${event.clientY}px`; }, true);
      addEventListener("mousedown", () => { dot.style.transform = "scale(.65)"; }, true);
      addEventListener("mouseup", () => { dot.style.transform = ""; }, true);
    };
    if (document.readyState === "loading") addEventListener("DOMContentLoaded", install); else install();
  });
}

async function visibleSoon(locator, ms = 5000) {
  return locator.first().waitFor({ state: "visible", timeout: ms }).then(() => true, () => false);
}

async function stepVocabulary() {
  // Vocabulary quiz: the word list on the page gives the meanings; listening questions are read with speechSynthesis.
  const narratingVocab = say("step-vocab");
  const words = new Map(await page.locator(".lp-words li").evaluateAll((items) => items.map((item) => [
    item.querySelector("span")?.textContent?.trim() ?? "", item.querySelector("strong[lang=en]")?.firstChild?.textContent?.trim() ?? "",
  ])));
  await click(page.getByRole("button", { name: /^Luyện \d+ từ này/ }));
  const finished = page.getByLabel(/^Xong: /).getByRole("button", { name: /^Tiếp: / });
  for (let i = 0; i < 40 && !(await finished.isVisible()); i++) {
    const card = page.locator(".lp-quiz-card");
    if (!(await card.isVisible())) { await sleep(500); continue; }
    await sleep(900);
    const kicker = await page.locator(".lp-quiz-kicker").textContent({ timeout: 1500 }).catch(() => null);
    if (kicker === null) continue;
    const answer = kicker.includes("nghĩa là")
      ? words.get((await page.locator(".lp-quiz-prompt").textContent())?.trim())
      : await page.evaluate(() => window.__demoSpoken);
    const option = page.locator(".lp-quiz-option").filter({ hasText: new RegExp(`^\\s*${String(answer).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`) });
    await click((await option.count()) ? option.first() : page.locator(".lp-quiz-option").first());
    const retry = page.getByRole("button", { name: "Tiếp", exact: true });
    if (await retry.isVisible().catch(() => false)) await click(retry);
    await sleep(900);
  }
  await narratingVocab;
  await sleep(1500);
  await click(finished);
}

async function stepGrammar() {
  const narratingGrammar = say("step-grammar");
  await sleep(800);
  await scroll(500);
  await sleep(1200);
  await scroll(500);
  await narratingGrammar;
  await click(button("Mình đã học xong"));
  await sleep(2000);
  await click(page.getByLabel(/^Xong: /).getByRole("button", { name: /^Tiếp: / }));
}

// ── Scenes (same order as the script) ────────────────────────────────────────
const account = { email: `demo.${Date.now()}@speakora-demo.dev`, password: "DemoSpeakora#2026" };

const scenes = {
  async intro() {
    await page.goto(`${BASE}/auth/sign-in`);
    await say("intro");
  },
  async signup() {
    await click(link("Bắt đầu miễn phí"));
    await page.waitForURL(/sign-up/);
    await page.waitForLoadState("networkidle");
    const narrating = say("signup");
    await type(page.locator("input[name=email]"), account.email);
    await type(page.locator("input[name=password]"), account.password);
    await narrating;
    await click(page.getByRole("button", { name: "Tạo tài khoản" }));
    await page.waitForURL(/onboarding/, { timeout: 30_000 });
    writeFileSync(path.join(work, "last-account.json"), JSON.stringify(account, null, 2));
  },
  async onboarding() {
    const narratingAbout = say("ob-about");
    await type(page.locator("#display-name"), NAME);
    await click(page.locator("label.unknown-choice"));
    await narratingAbout;
    await click(button("Tiếp tục"));

    const narratingGoal = say("ob-goal");
    await click(page.locator("label.goal-choice").nth(0));
    await click(page.locator("label.goal-choice").nth(1));
    await narratingGoal;
    await click(button("Tiếp tục"));

    const narratingRhythm = say("ob-rhythm");
    await click(page.locator("label.minute-choice").filter({ hasText: "15" }));
    await click(page.locator("label.topic-choice").nth(0));
    await click(page.locator("label.topic-choice").nth(1));
    await narratingRhythm;
    await click(button("Tiếp tục"));

    await say("ob-check");
    await click(button("Kiểm tra nhanh"));
    for (let i = 0; i < 3; i++) await answerPracticeQuestion();
    await cut(() => button("Bắt đầu học").waitFor({ timeout: 10 * 60_000 }));
    const narratingResult = say("ob-result");
    await sleep(1500);
    await scroll(500);
    await sleep(1500);
    await scroll(500);
    await narratingResult;
    await click(button("Bắt đầu học"));
    await cut(() => page.waitForURL(/dashboard/, { timeout: 30_000 }));
  },
  async home() {
    await page.waitForLoadState("networkidle");
    await say("home");
    await click(link("Tạo lộ trình"));
    await cut(() => page.waitForLoadState("networkidle"));
    const narrating = say("roadmap");
    await click(button("Xem lộ trình đề xuất"));
    await sleep(1500);
    await scroll(400);
    await narrating;
    await click(page.getByRole("button", { name: /^Tạo lộ trình/ }));
    await cut(() => page.waitForLoadState("networkidle"));
    await sleep(1500);
  },
  async step() {
    await page.goto(`${BASE}/learning-path`);
    await cut(() => page.waitForLoadState("networkidle"));
    await say("step");
    await click(page.locator(".lp-today-actions a").first());
    await cut(() => page.waitForURL(/steps/).then(() => page.waitForLoadState("networkidle")));

    // Tasks already done (a resumed --test run) are skipped.
    if (await visibleSoon(page.getByRole("button", { name: /^Luyện \d+ từ này/ }))) await stepVocabulary();
    if (await visibleSoon(button("Mình đã học xong"))) await stepGrammar();

    const narratingSpeaking = say("step-speaking");
    await click(page.getByRole("button", { name: "Luyện nói", exact: true }));
    await cut(() => page.getByRole("button", { name: "Bắt đầu ghi âm" }).waitFor({ timeout: 60_000 }));
    await narratingSpeaking;
    await answerPracticeQuestion();
    await sleep(1500);
  },
  async pronounce() {
    await page.goto(`${BASE}/vocabulary`);
    await cut(() => page.waitForLoadState("networkidle"));
    const narrating = say("pronounce");
    await sleep(800);
    await click(page.locator("a[href^='/vocabulary/topics/']").first());
    await cut(() => page.waitForURL(/vocabulary\/topics/).then(() => page.waitForLoadState("networkidle")));
    await click(button("Chỉ luyện phát âm"));
    await cut(() => page.locator("button[aria-label='Bắt đầu ghi âm']:visible").first().waitFor({ timeout: 60_000 }));
    await narrating;
    await click(page.locator("button:visible").filter({ hasText: "Nghe phát âm mẫu" }).first());
    await sleep(2500);
    await speak({
      start: page.locator("button[aria-label='Bắt đầu ghi âm']:visible").first(),
      stop: page.locator("button[aria-label='Dừng ghi âm']:visible").first(),
      // Stopping sends the recording at once.
      done: () => page.locator("button[aria-label='Dừng ghi âm']:visible").first().waitFor({ state: "hidden", timeout: 5 * 60_000 }),
      seconds: 2,
    });
    if (await visibleSoon(button("Chấm phát âm"), 1500)) await click(button("Chấm phát âm"));
    await cut(() => page.getByRole("button", { name: /Từ tiếp theo|Xem tổng kết|Chấm lại bản ghi/ }).first().waitFor({ timeout: 2 * 60_000 }));
    await sleep(3500);
  },
  async conversation() {
    await page.goto(`${BASE}/conversation`);
    await cut(() => page.waitForLoadState("networkidle"));
    const narrating = say("conversation");
    await sleep(1200);
    await click(page.locator("a[href^='/conversation/session?scenario=']").first());
    await cut(() => page.waitForURL(/conversation\/session/).then(() => page.waitForLoadState("networkidle")));
    await sleep(1000);
    await scroll(300);
    await narrating;
    await click(button("Bắt đầu hội thoại"));
    const knob = page.locator("button[aria-label='Ghi âm lời thoại']");
    // The AI gives feedback only after at least 3 turns.
    for (let turn = 0; turn < 3; turn++) {
      await knob.and(page.locator(":not([disabled])")).waitFor({ timeout: 2 * 60_000 });
      await page.getByText("AI đang nói").first().waitFor({ state: "hidden", timeout: 2 * 60_000 }).catch(() => {});
      await sleep(600);
      await speak({ start: knob, stop: page.locator("button[aria-label='Dừng ghi âm và gửi']"), done: knob });
      // Let the AI answer out loud before the next turn.
      await page.getByText(/AI đang (trả lời|nói)/).first().waitFor({ timeout: 60_000 }).catch(() => {});
      await knob.and(page.locator(":not([disabled])")).waitFor({ timeout: 2 * 60_000 });
      await page.getByText("AI đang nói").first().waitFor({ state: "hidden", timeout: 2 * 60_000 }).catch(() => {});
    }
    await click(button("Kết thúc"));
    await cut(() => page.getByText("Nhận xét chung").first().waitFor({ timeout: 3 * 60_000 }));
    const narratingEnd = say("conversation-end");
    await sleep(1000);
    await scroll(500);
    await sleep(1500);
    await scroll(500);
    await narratingEnd;
  },
  async ielts() {
    await page.goto(`${BASE}/ielts`);
    await cut(() => page.waitForLoadState("networkidle"));
    const narrating = say("ielts");
    await sleep(1200);
    await click(button("Bắt đầu phiên luyện"));
    await cut(() => page.getByRole("button", { name: "Bắt đầu ghi âm" }).waitFor({ timeout: 60_000 }));
    await narrating;
    await answerPracticeQuestion();
    await sleep(1500);
  },
  async profile() {
    await page.goto(`${BASE}/profile`);
    await cut(() => page.waitForLoadState("networkidle"));
    const narrating = say("profile");
    await sleep(1000);
    await scroll(600);
    await sleep(1000);
    await page.goto(`${BASE}/history`);
    await cut(() => page.waitForLoadState("networkidle"));
    await narrating;
    await sleep(800);
    await page.goto(`${BASE}/leaderboard`);
    await cut(() => page.waitForLoadState("networkidle"));
    await say("leaderboard");
  },
  async outro() {
    await page.goto(`${BASE}/dashboard`);
    await cut(() => page.waitForLoadState("networkidle"));
    await say("outro");
  },
};

// ── Capture processes ────────────────────────────────────────────────────────
function startScreen(file) {
  return new Promise((resolve, reject) => {
    const ffmpeg = spawn(FFMPEG, ["-hide_banner", "-y", "-f", "gdigrab", "-framerate", "30", "-draw_mouse", "0", "-i", "desktop",
      "-c:v", "libx264", "-preset", "ultrafast", "-crf", "18", "-pix_fmt", "yuv420p", file], { stdio: ["pipe", "ignore", "pipe"] });
    let log = "";
    ffmpeg.stderr.on("data", (chunk) => {
      log += chunk;
      const match = /start (\d+\.\d+)/.exec(log);
      if (match && !timeline.videoStart) { timeline.videoStart = Number(match[1]) * 1000; resolve(ffmpeg); }
    });
    ffmpeg.on("exit", (code) => { if (!timeline.videoStart) reject(new Error(`ffmpeg exited (${code}):\n${log}`)); });
  });
}

function startAudio(systemFile, micFile) {
  return new Promise((resolve, reject) => {
    const recorder = spawn(PYTHON, [path.join(here, "record_audio.py"), systemFile, micFile], { stdio: ["pipe", "pipe", "inherit"] });
    let log = "";
    recorder.stdout.on("data", (chunk) => {
      log += chunk;
      for (const match of log.matchAll(/START (\w+) (\d+\.\d+)/g)) timeline[`${match[1]}Start`] = Number(match[2]) * 1000;
      if (timeline.systemStart && timeline.micStart) resolve(recorder);
    });
    recorder.on("exit", (code) => { if (!timeline.micStart) reject(new Error(`audio recorder exited (${code})`)); });
  });
}

const stopProcess = (child, input) => new Promise((resolve) => { child.on("exit", resolve); child.stdin.end(input); });

// ── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  console.log("Chuẩn bị giọng đọc…");
  narration = buildNarration();
  const browserArgs = ["--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream"];
  if (TEST) browserArgs.push("--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${buildTestAnswer()}`);
  else browserArgs.push("--kiosk", "--start-fullscreen");

  const browser = await chromium.launch({ headless: TEST, args: browserArgs, ignoreDefaultArgs: ["--enable-automation"] });
  const context = await browser.newContext({ viewport: TEST ? { width: 1280, height: 720 } : null, locale: "vi-VN" });
  await context.addCookies([{ name: "speakora-locale", value: "vi", url: BASE }]);
  await context.grantPermissions(["microphone"], { origin: BASE });
  page = await context.newPage();
  page.on("dialog", (dialog) => void dialog.accept());
  await cursorOverlay();

  const order = Object.keys(scenes);
  let first = 0;
  if (FROM) {
    first = order.indexOf(FROM);
    if (first < 0) throw new Error(`Unknown scene "${FROM}". Scenes: ${order.join(", ")}`);
    Object.assign(account, JSON.parse(readFileSync(path.join(work, "last-account.json"), "utf8")));
    await page.goto(`${BASE}/auth/sign-in`);
    await page.locator("input[name=email]").fill(account.email);
    await page.locator("input[name=password]").fill(account.password);
    await page.getByRole("button", { name: "Đăng nhập" }).click();
    await page.waitForURL((url) => !url.pathname.startsWith("/auth"), { timeout: 30_000 });
  } else {
    await page.goto(`${BASE}/auth/sign-in`);
  }

  const raw = (name) => path.join(work, "raw", name);
  let screen, audio;
  if (!TEST) {
    console.log("Bắt đầu quay…");
    audio = await startAudio(raw("system.wav"), raw("mic.wav"));
    screen = await startScreen(raw("screen.mkv"));
    await sleep(800);
  }

  let failure = null;
  for (const name of order.slice(first)) {
    console.log(`▶ ${name}`);
    try {
      await scenes[name]();
      if (TEST) await page.screenshot({ path: path.join(work, "debug", `${name}-done.png`), fullPage: true });
    } catch (error) {
      failure = error;
      await page.screenshot({ path: path.join(work, "debug", `${name}.png`), fullPage: true }).catch(() => {});
      console.error(`✗ ${name}: ${error.message}\n  Ảnh chụp: demo-video/debug/${name}.png`);
      break;
    }
  }
  await sleep(1200);
  timeline.end = Date.now();

  if (!TEST) {
    await stopProcess(screen, "q");
    await stopProcess(audio, "");
  }
  await browser.close();
  writeFileSync(path.join(work, "raw", "timeline.json"), JSON.stringify(timeline, null, 2));
  if (failure) process.exit(1);
  if (!TEST) {
    console.log("Đang dựng video…");
    render(work);
    console.log("Xong: demo-video/out/demo.mp4");
  } else {
    console.log("Chạy thử xong.");
  }
}

main().catch((error) => { console.error(error); process.exit(1); });

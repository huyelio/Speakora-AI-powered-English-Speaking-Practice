// Renders demo-video/out/demo.mp4 from demo-video/raw (screen, system audio with the narration, microphone, timeline.json).
// Run on its own to re-render after editing: node scripts/demo-video/render.mjs
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FFMPEG = process.env.FFMPEG ?? "ffmpeg";

export function render(work) {
  const raw = (name) => path.join(work, "raw", name);
  const timeline = JSON.parse(readFileSync(raw("timeline.json"), "utf8"));
  const t0 = timeline.videoStart;
  const sec = (ms) => ((ms - t0) / 1000).toFixed(3);
  const end = sec(timeline.end);

  /** Shifts an audio stream that started at `startMs` onto the video clock. */
  const align = (startMs) => {
    const offset = (startMs - t0) / 1000;
    return offset >= 0 ? `adelay=${Math.round(offset * 1000)}:all=1` : `atrim=start=${(-offset).toFixed(3)},asetpts=PTS-STARTPTS`;
  };
  const windows = (spans, before = 0, after = 0) => spans.map(({ from, to }) => `between(t\\,${(Number(sec(from)) - before).toFixed(3)}\\,${(Number(sec(to)) + after).toFixed(3)})`).join("+");

  const inputs = ["-i", raw("screen.mkv"), "-i", raw("system.wav"), "-i", raw("mic.wav")];
  const filters = [];
  const mix = [];

  filters.push(`[1:a]${align(timeline.systemStart)}[sys]`);
  mix.push("[sys]");

  // The microphone is only heard while you were speaking an answer.
  const speaking = windows(timeline.speaks, 0.2, 0.6);
  filters.push(`[2:a]${align(timeline.micStart)},volume=0:enable='${speaking ? `not(${speaking})` : "1"}',volume=1.6[mic]`);
  mix.push("[mic]");

  // The narration was played out loud during recording, so it is already in the system-audio track.
  filters.push(`${mix.join("")}amix=inputs=${mix.length}:normalize=0:duration=longest,atrim=end=${end}[mix]`);

  const cuts = windows(timeline.cuts);
  if (cuts) {
    filters.push(`[0:v]trim=end=${end},select='not(${cuts})',setpts=N/FRAME_RATE/TB[v]`);
    filters.push(`[mix]aselect='not(${cuts})',asetpts=N/SR/TB[a]`);
  } else {
    filters.push(`[0:v]trim=end=${end},setpts=PTS-STARTPTS[v]`);
    filters.push("[mix]anull[a]");
  }

  execFileSync(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", ...inputs,
    "-filter_complex", filters.join(";"), "-map", "[v]", "-map", "[a]",
    "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-r", "30",
    "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", path.join(work, "out", "demo.mp4")], { stdio: "inherit" });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  render(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../demo-video"));
  console.log("Xong: demo-video/out/demo.mp4");
}

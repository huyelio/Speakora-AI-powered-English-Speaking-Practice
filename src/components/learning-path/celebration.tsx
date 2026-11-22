"use client";

import { ArrowRight, Check, Trophy, Volume2, VolumeX } from "lucide-react";
import Link from "next/link";
import React, { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useT } from "../../i18n/client";
import type { ActivityType } from "../../modules/learning-path/catalog/types";
import { celebrationNumbers } from "../../modules/learning-path/rewards";
import type { RoadmapReward } from "../../modules/learning-path/types";
import { activityTaskLabels } from "./labels";

type Celebrate = (reward: RoadmapReward) => void;
const CelebrationContext = createContext<Celebrate | null>(null);

/** Opens the reward overlay; null outside a step page, where completions are not celebrated this way. */
export function useCelebrate(): Celebrate | null {
  return useContext(CelebrationContext);
}

const muteKey = "speakora-sfx-muted";
function readMuted() {
  try { return window.localStorage.getItem(muteKey) === "1"; } catch { return false; }
}
function writeMuted(muted: boolean) {
  try { window.localStorage.setItem(muteKey, muted ? "1" : "0"); } catch { /* The choice lasts for this page only. */ }
}
const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * A quick cue for one practice answer: a bright rising pair when right, a soft falling pair when wrong. It follows
 * the same mute choice as the celebration overlay.
 */
export function playAnswerTone(right: boolean) {
  if (readMuted()) return;
  try {
    const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Context) return;
    const audio = new Context();
    const notes = right ? [783.99, 1174.66] : [311.13, 233.08];
    notes.forEach((frequency, index) => {
      const start = audio.currentTime + index * 0.08;
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.type = right ? "triangle" : "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(right ? 0.16 : 0.12, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);
      oscillator.connect(gain).connect(audio.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.3);
    });
    window.setTimeout(() => void audio.close(), 600);
  } catch { /* Sound is a nicety; the visual feedback stays. */ }
}

/** A short synthesized chime (no audio files): two notes for a task, a rising arpeggio for a step. */
function playChime(big: boolean) {
  try {
    const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Context) return;
    const audio = new Context();
    const notes = big ? [523.25, 659.25, 783.99, 1046.5] : [659.25, 987.77];
    notes.forEach((frequency, index) => {
      const start = audio.currentTime + index * (big ? 0.11 : 0.09);
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.type = "triangle";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.22, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + (big && index === notes.length - 1 ? 0.9 : 0.35));
      oscillator.connect(gain).connect(audio.destination);
      oscillator.start(start);
      oscillator.stop(start + 1);
    });
    window.setTimeout(() => void audio.close(), 2000);
  } catch { /* Sound is a bonus; the overlay works without it. */ }
}

/** Confetti on a canvas over the overlay; stops by itself. */
function Confetti({ pieces }: { pieces: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const styles = getComputedStyle(document.documentElement);
    const colors = ["--a5-orange", "--a5-mustard", "--a5-olive", "--a5-teal", "--a5-rose"]
      .map((name) => styles.getPropertyValue(name).trim()).filter(Boolean);
    const width = (canvas.width = canvas.offsetWidth * devicePixelRatio);
    const height = (canvas.height = canvas.offsetHeight * devicePixelRatio);
    const particles = Array.from({ length: pieces }, () => ({
      x: width / 2 + (Math.random() - 0.5) * width * 0.2, y: height * 0.45,
      vx: (Math.random() - 0.5) * 26 * devicePixelRatio, vy: (-Math.random() * 22 - 8) * devicePixelRatio,
      size: (6 + Math.random() * 8) * devicePixelRatio, spin: Math.random() * Math.PI, turn: (Math.random() - 0.5) * 0.3,
      color: colors[Math.floor(Math.random() * colors.length)] || "#e07a3f", round: Math.random() < 0.3,
    }));
    const started = performance.now();
    let frame = 0;
    const draw = (now: number) => {
      const elapsed = now - started;
      context.clearRect(0, 0, width, height);
      context.globalAlpha = Math.max(0, 1 - Math.max(0, elapsed - 1800) / 800);
      for (const particle of particles) {
        particle.vy += 0.6 * devicePixelRatio;
        particle.vx *= 0.985;
        particle.x += particle.vx;
        particle.y += particle.vy;
        particle.spin += particle.turn;
        context.save();
        context.translate(particle.x, particle.y);
        context.rotate(particle.spin);
        context.fillStyle = particle.color;
        if (particle.round) {
          context.beginPath();
          context.arc(0, 0, particle.size / 2, 0, Math.PI * 2);
          context.fill();
        } else {
          context.fillRect(-particle.size / 2, -particle.size / 3, particle.size, particle.size / 1.6);
        }
        context.restore();
      }
      if (elapsed < 2600) frame = requestAnimationFrame(draw);
      else context.clearRect(0, 0, width, height);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [pieces]);
  return <canvas ref={canvasRef} className="lp-confetti" aria-hidden="true" />;
}

/** Counts from 0 to `value`, or shows it at once when motion is reduced. */
function useCountUp(value: number, delay: number) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (reducedMotion() || value === 0) { setShown(value); return; }
    let frame = 0;
    const started = performance.now() + delay;
    const tick = (now: number) => {
      const progress = Math.min(1, Math.max(0, (now - started) / 900));
      setShown(Math.round(value * (1 - Math.pow(1 - progress, 3))));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, delay]);
  return shown;
}

export type CelebrationOverlayProps = {
  reward: RoadmapReward;
  taskType: ActivityType;
  stepOrder: number;
  /** The task to go to next in this step; null when nothing in the step is left. */
  nextTask: { id: string; type: ActivityType } | null;
  nextStep: { id: string; orderIndex: number; title: string } | null | undefined;
  onContinue: (nextTaskId: string | null) => void;
};

/**
 * Full-screen reward after a roadmap completion: the task (or the whole step), the XP gained counting up, the level
 * bar and, for a step, confetti and the next step. Focus starts on the main button; Esc closes.
 */
export function CelebrationOverlay({ reward, taskType, stepOrder, nextTask, nextStep, onContinue }: CelebrationOverlayProps) {
  const t = useT();
  const numbers = celebrationNumbers(reward);
  const big = reward.stepCompleted;
  const shownXp = useCountUp(numbers.gained, 450);
  const [muted, setMuted] = useState(true);
  const [motion, setMotion] = useState(false);
  const [barFilled, setBarFilled] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const close = () => onContinue(big ? null : nextTask?.id ?? null);
  // Esc reads the latest close; the mount effect below runs once per overlay.
  const closeRef = useRef(close);
  closeRef.current = close;

  useEffect(() => {
    const isMuted = readMuted();
    setMuted(isMuted);
    setMotion(!reducedMotion());
    if (!isMuted) playChime(big);
    mainRef.current?.focus();
    const timer = window.setTimeout(() => setBarFilled(true), 500);
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") closeRef.current(); };
    window.addEventListener("keydown", onKey);
    return () => { window.clearTimeout(timer); window.removeEventListener("keydown", onKey); };
  }, [big]);

  function toggleMute() {
    const next = !muted;
    writeMuted(next);
    setMuted(next);
    if (!next) playChime(false);
  }

  const title = big ? t("Hoàn thành Bước {0}!", stepOrder) : t("Xong: {0}!", t.dynamic(activityTaskLabels[taskType]));
  return (
    <div className={`lp-celebrate${big ? " is-step" : ""}`} role="dialog" aria-modal="true" aria-labelledby="lp-celebrate-title">
      {motion && <Confetti pieces={big ? 160 : 60} />}
      <div className="lp-celebrate-card">
        <button type="button" className="lp-celebrate-mute" onClick={toggleMute} aria-pressed={!muted}
          aria-label={muted ? t("Bật âm thanh") : t("Tắt âm thanh")}>
          {muted ? <VolumeX aria-hidden="true" size={18} /> : <Volume2 aria-hidden="true" size={18} />}
        </button>
        <span className="lp-celebrate-badge" aria-hidden="true">{big ? <Trophy size={52} strokeWidth={2.2} /> : <Check size={56} strokeWidth={3} />}</span>
        <h2 id="lp-celebrate-title">{title}</h2>
        {big && <p className="lp-celebrate-sub">{t("Bạn đã làm xong tất cả các việc của bước này.")}</p>}

        {numbers.gained > 0 && (
          <div className="lp-celebrate-xp" aria-label={t("+{0} XP", numbers.gained)}>
            <strong aria-hidden="true">+{shownXp} XP</strong>
            {reward.stepXp > 0 && <span>{t("{0} XP việc học + {1} XP thưởng hoàn thành bước", reward.activityXp, reward.stepXp)}</span>}
          </div>
        )}

        <div className="lp-celebrate-level">
          <p>
            <span>{numbers.leveledUp ? <strong className="lp-level-up">{t("Lên cấp {0}!", reward.level)}</strong> : t("Cấp {0}", reward.level)}</span>
            <span>{t("Còn {0} XP để lên cấp {1}", numbers.xpToNextLevel, reward.level + 1)}</span>
          </p>
          <div className="lp-celebrate-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(numbers.toPercent)}>
            <span style={{ width: `${barFilled ? numbers.toPercent : numbers.fromPercent}%` }} />
          </div>
        </div>

        <div className="lp-celebrate-actions">
          {big ? (
            <>
              {nextStep ? (
                <Link ref={mainRef as React.Ref<HTMLAnchorElement>} className="a5-btn" href={`/learning-path/steps/${nextStep.id}`}>
                  {t("Sang Bước {0}: {1}", nextStep.orderIndex, t.dynamic(nextStep.title))}<ArrowRight aria-hidden="true" size={20} />
                </Link>
              ) : (
                <Link ref={mainRef as React.Ref<HTMLAnchorElement>} className="a5-btn" href="/learning-path">
                  {t("Về lộ trình")}<ArrowRight aria-hidden="true" size={20} />
                </Link>
              )}
              <button type="button" className="a5-btn a5-btn-ghost" onClick={close}>{t("Ở lại bước này")}</button>
            </>
          ) : (
            <button ref={mainRef as React.Ref<HTMLButtonElement>} type="button" className="a5-btn" onClick={close}>
              {nextTask ? t("Tiếp: {0}", t.dynamic(activityTaskLabels[nextTask.type])) : t("Tiếp tục")}<ArrowRight aria-hidden="true" size={20} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Holds the rewards to celebrate on a step page, one overlay at a time. `describe` turns a reward into the overlay's
 * context from the latest step data; `onContinue` receives the task to open next (null to stay).
 */
export function CelebrationProvider({ describe, onContinue, children }: {
  describe: (reward: RoadmapReward) => Omit<CelebrationOverlayProps, "reward" | "onContinue"> | null;
  onContinue: (nextTaskId: string | null) => void;
  children: ReactNode;
}) {
  const [queue, setQueue] = useState<RoadmapReward[]>([]);
  const celebrate = useCallback<Celebrate>((reward) => setQueue((current) => [...current, reward]), []);
  const current = queue[0] ?? null;
  const context = current ? describe(current) : null;
  const next = useCallback((nextTaskId: string | null) => {
    setQueue((items) => items.slice(1));
    onContinue(nextTaskId);
  }, [onContinue]);

  return (
    <CelebrationContext.Provider value={celebrate}>
      {children}
      {current && context && <CelebrationOverlay key={`${current.stepId}:${current.activityId}`} reward={current} onContinue={next} {...context} />}
    </CelebrationContext.Provider>
  );
}

/**
 * The focus timer: alternating focus and break phases, kept as plain data so
 * the tab can run it and an agent can read it. Time is always passed in, so
 * the same functions serve the live clock and the tests.
 */

export type FocusPhase = "focus" | "break";

export interface FocusTimerSettings {
  focusMinutes: number;
  breakMinutes: number;
}

export interface FocusTimer {
  phase: FocusPhase;
  /** When the running phase ends, in epoch milliseconds; null while paused. */
  endsAt: number | null;
  /** What was left on the clock when it was paused. */
  pausedMs: number;
}

export const DEFAULT_FOCUS_SETTINGS: FocusTimerSettings = {
  focusMinutes: 25,
  breakMinutes: 5,
};
export const MIN_PHASE_MINUTES = 1;
export const MAX_PHASE_MINUTES = 180;

const MINUTE_MS = 60_000;

export function clampPhaseMinutes(minutes: number, fallback: number): number {
  if (!Number.isFinite(minutes)) return fallback;
  return Math.min(MAX_PHASE_MINUTES, Math.max(MIN_PHASE_MINUTES, Math.round(minutes)));
}

function phaseMs(phase: FocusPhase, settings: FocusTimerSettings): number {
  return (
    (phase === "focus" ? settings.focusMinutes : settings.breakMinutes) * MINUTE_MS
  );
}

/** A full focus phase, running from `now`. */
export function startFocusTimer(
  settings: FocusTimerSettings,
  now: number,
): FocusTimer {
  return { phase: "focus", endsAt: now + phaseMs("focus", settings), pausedMs: 0 };
}

export function timerMsLeft(timer: FocusTimer, now: number): number {
  return timer.endsAt === null ? timer.pausedMs : Math.max(0, timer.endsAt - now);
}

export function pauseFocusTimer(timer: FocusTimer, now: number): FocusTimer {
  if (timer.endsAt === null) return timer;
  return { phase: timer.phase, endsAt: null, pausedMs: timerMsLeft(timer, now) };
}

export function resumeFocusTimer(timer: FocusTimer, now: number): FocusTimer {
  if (timer.endsAt !== null) return timer;
  return { phase: timer.phase, endsAt: now + timer.pausedMs, pausedMs: 0 };
}

/**
 * Roll a running timer forward to `now`. Each finished phase starts the next
 * from the moment it ended, so a tab that slept through a break wakes up in
 * the right phase with the right time left.
 */
export function advanceFocusTimer(
  timer: FocusTimer,
  settings: FocusTimerSettings,
  now: number,
): FocusTimer {
  let { phase, endsAt } = timer;
  if (endsAt === null) return timer;
  while (endsAt <= now) {
    phase = phase === "focus" ? "break" : "focus";
    endsAt += phaseMs(phase, settings);
  }
  return phase === timer.phase && endsAt === timer.endsAt
    ? timer
    : { phase, endsAt, pausedMs: 0 };
}

/** Minutes and seconds, rounded up so a running clock never shows 0:00. */
export function formatClock(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1_000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

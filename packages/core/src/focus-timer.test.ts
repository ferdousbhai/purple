import { describe, expect, it } from "vitest";
import {
  advanceFocusTimer,
  clampPhaseMinutes,
  formatClock,
  pauseFocusTimer,
  resumeFocusTimer,
  startFocusTimer,
  timerMsLeft,
} from "./focus-timer";

const settings = { focusMinutes: 25, breakMinutes: 5 };
const MINUTE = 60_000;

describe("focus timer", () => {
  it("counts a focus phase down and holds its place while paused", () => {
    const running = startFocusTimer(settings, 1_000);
    expect(timerMsLeft(running, 1_000 + 10 * MINUTE)).toBe(15 * MINUTE);

    const paused = pauseFocusTimer(running, 1_000 + 10 * MINUTE);
    expect(timerMsLeft(paused, 1_000 + 60 * MINUTE)).toBe(15 * MINUTE);
    expect(advanceFocusTimer(paused, settings, 1_000 + 60 * MINUTE)).toBe(paused);

    const resumed = resumeFocusTimer(paused, 2_000_000);
    expect(resumed.endsAt).toBe(2_000_000 + 15 * MINUTE);
  });

  it("moves to the break when focus ends, from the moment it ended", () => {
    const running = startFocusTimer(settings, 0);
    expect(advanceFocusTimer(running, settings, 24 * MINUTE)).toBe(running);
    expect(advanceFocusTimer(running, settings, 25 * MINUTE + 500)).toEqual({
      phase: "break",
      endsAt: 30 * MINUTE,
      pausedMs: 0,
    });
  });

  it("lands in the right phase after sleeping through several", () => {
    const woke = advanceFocusTimer(startFocusTimer(settings, 0), settings, 62 * MINUTE);
    // 0-25 focus, 25-30 break, 30-55 focus, 55-60 break, 60-85 focus.
    expect(woke).toEqual({ phase: "focus", endsAt: 85 * MINUTE, pausedMs: 0 });
  });

  it("formats the clock and bounds phase lengths", () => {
    expect(formatClock(25 * MINUTE)).toBe("25:00");
    expect(formatClock(61_200)).toBe("1:02");
    expect(formatClock(-5)).toBe("0:00");
    expect(clampPhaseMinutes(0, 25)).toBe(1);
    expect(clampPhaseMinutes(999, 25)).toBe(180);
    expect(clampPhaseMinutes(Number.NaN, 25)).toBe(25);
  });
});

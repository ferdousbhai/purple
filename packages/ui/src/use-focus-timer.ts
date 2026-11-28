/**
 * The focus timer's clock: runs the plain timer from @purple/core against
 * the wall clock, remembers the listener's phase lengths, and rings when a
 * phase ends. The timer lives above the routes, so it keeps counting while
 * the listener moves between the studio and the feed.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import {
  advanceFocusTimer,
  clampPhaseMinutes,
  DEFAULT_FOCUS_SETTINGS,
  pauseFocusTimer,
  resumeFocusTimer,
  startFocusTimer,
  type FocusPhase,
  type FocusTimer,
  type FocusTimerSettings,
} from "@purple/core/focus-timer";
import { isJsonNumber, jsonMembers, type JsonValue } from "@purple/core/json";

const SETTINGS_KEY = "purple.focus-timer.v1";

export function parseFocusSettings(value: JsonValue): FocusTimerSettings {
  const fields = jsonMembers(value);
  const focus = fields?.get("focusMinutes");
  const rest = fields?.get("breakMinutes");
  return {
    focusMinutes: clampPhaseMinutes(
      isJsonNumber(focus) ? focus : Number.NaN,
      DEFAULT_FOCUS_SETTINGS.focusMinutes,
    ),
    breakMinutes: clampPhaseMinutes(
      isJsonNumber(rest) ? rest : Number.NaN,
      DEFAULT_FOCUS_SETTINGS.breakMinutes,
    ),
  };
}

function loadSettings(): FocusTimerSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (raw === null) return DEFAULT_FOCUS_SETTINGS;
    const parsed: JsonValue = JSON.parse(raw);
    return parseFocusSettings(parsed);
  } catch {
    return DEFAULT_FOCUS_SETTINGS;
  }
}

/** Two soft sine notes: rising into a break, falling back into focus. */
function ring(context: AudioContext, phase: FocusPhase): void {
  const notes = phase === "break" ? [659.25, 880] : [880, 659.25];
  for (const [index, frequency] of notes.entries()) {
    const startsAt = context.currentTime + index * 0.35;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.frequency.value = frequency;
    envelope.gain.setValueAtTime(0, startsAt);
    envelope.gain.linearRampToValueAtTime(0.2, startsAt + 0.02);
    envelope.gain.exponentialRampToValueAtTime(0.001, startsAt + 1.4);
    oscillator.connect(envelope).connect(context.destination);
    oscillator.start(startsAt);
    oscillator.stop(startsAt + 1.5);
  }
}

export function useFocusTimer() {
  const [settings, setSettings] = useState(loadSettings);
  const [timer, setTimer] = useState<FocusTimer | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const chimeRef = useRef<AudioContext | null>(null);

  /** Call inside the click: the chime needs a context a gesture resumed. */
  const armChime = useCallback(() => {
    try {
      chimeRef.current ??= new AudioContext();
      void chimeRef.current.resume();
    } catch {
      // No audio output; the clock and the tab title still mark the phase.
    }
  }, []);

  const start = useCallback(() => {
    armChime();
    setTimer((current) =>
      current
        ? resumeFocusTimer(current, Date.now())
        : startFocusTimer(settingsRef.current, Date.now()),
    );
  }, [armChime]);

  const pause = useCallback(() => {
    setTimer((current) => current && pauseFocusTimer(current, Date.now()));
  }, []);

  const reset = useCallback(() => setTimer(null), []);

  const changeSettings = useCallback((next: FocusTimerSettings) => {
    const clamped = {
      focusMinutes: clampPhaseMinutes(next.focusMinutes, settingsRef.current.focusMinutes),
      breakMinutes: clampPhaseMinutes(next.breakMinutes, settingsRef.current.breakMinutes),
    };
    setSettings(clamped);
    try {
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(clamped));
    } catch {
      // Storage unavailable; the lengths hold for this visit.
    }
  }, []);

  useEffect(() => {
    if (timer?.endsAt == null) return;
    const handle = window.setTimeout(() => {
      const next = advanceFocusTimer(timer, settingsRef.current, Date.now());
      if (next === timer) return;
      const context = chimeRef.current;
      if (context?.state === "running") ring(context, next.phase);
      setTimer(next);
    }, Math.max(0, timer.endsAt - Date.now()));
    return () => window.clearTimeout(handle);
  }, [timer]);

  useEffect(() => () => void chimeRef.current?.close(), []);

  return { timer, settings, start, pause, reset, changeSettings };
}

export type FocusTimerControls = ReturnType<typeof useFocusTimer>;

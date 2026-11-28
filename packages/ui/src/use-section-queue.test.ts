import { describe, expect, it } from "vitest";
import { parseAmbientLevels } from "./use-ambient-layers";
import { parseFocusSettings } from "./use-focus-timer";
import { nextQueueIndex, type SectionQueue } from "./use-section-queue";

function queueOf(kind: SectionQueue["kind"], count: number): SectionQueue {
  return {
    kind,
    label: "TEST",
    sections: Array.from({ length: count }, (_, index) => ({
      code: `s("bd*${index + 1}")`,
      title: `Section ${index + 1}`,
      durationMs: 60_000,
    })),
  };
}

describe("nextQueueIndex", () => {
  it("walks a set to its last section and holds there", () => {
    const set = queueOf("set", 3);
    expect(nextQueueIndex(set, 0)).toBe(1);
    expect(nextQueueIndex(set, 1)).toBe(2);
    expect(nextQueueIndex(set, 2)).toBeNull();
  });

  it("wraps a station around, unless it has one track to play", () => {
    expect(nextQueueIndex(queueOf("station", 3), 2)).toBe(0);
    expect(nextQueueIndex(queueOf("station", 1), 0)).toBeNull();
  });
});

describe("stored session settings", () => {
  it("bounds layer levels and silences anything unreadable", () => {
    expect(parseAmbientLevels({ rain: 0.4, brown: 7, pink: "loud" })).toEqual({
      rain: 0.4,
      brown: 1,
      pink: 0,
      white: 0,
    });
    expect(parseAmbientLevels(null)).toEqual({ rain: 0, brown: 0, pink: 0, white: 0 });
  });

  it("falls back to 25 and 5 minutes for unusable timer lengths", () => {
    expect(parseFocusSettings({ focusMinutes: 50, breakMinutes: "x" })).toEqual({
      focusMinutes: 50,
      breakMinutes: 5,
    });
  });
});

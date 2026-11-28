/**
 * The moods a shared pattern can be filed under, so a listener with
 * no agent can press play on one and hear its patterns back to back. The ids
 * are stored in D1 and travel in URLs; add to the end, never rename.
 */
export const MOODS = [
  { id: "focus", label: "FOCUS", blurb: "steady and sparse, nothing that asks for attention" },
  { id: "lofi", label: "LO-FI", blurb: "dusty drums, warm keys, a slow nod" },
  { id: "ambient", label: "AMBIENT", blurb: "no drums, long tones, lots of room" },
  { id: "piano", label: "PIANO", blurb: "piano first, little else" },
  { id: "energy", label: "ENERGY", blurb: "club tempos and breaks for a second wind" },
  { id: "arcade", label: "ARCADE", blurb: "chiptune leads and square-wave bass" },
] as const;

export type MoodId = (typeof MOODS)[number]["id"];

export const MOOD_IDS: readonly string[] = MOODS.map(({ id }) => id);

/** How long one feed pattern plays before the next fades in. */
export const FEED_TRACK_MS = 3 * 60_000;

export function isMoodId(value: string): value is MoodId {
  return MOOD_IDS.includes(value);
}

export function moodLabel(id: string): string | null {
  return MOODS.find((mood) => mood.id === id)?.label ?? null;
}

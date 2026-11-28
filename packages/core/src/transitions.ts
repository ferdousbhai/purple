/** Every crossfade is an agent handing one section of a set to the next, so
 * the default is a blend (about 32 seconds at Purple's 30 cycles a minute)
 * rather than a cut. */
export const DEFAULT_TRANSITION_CYCLES = 16;

const MIN_TRANSITION_LEAD_CYCLES = 0.25;

export function getTransitionStartCycle(currentCycle: number): number {
  assertFiniteNumber(currentCycle, "current cycle");
  return Math.ceil(currentCycle + MIN_TRANSITION_LEAD_CYCLES);
}

/** How one section hands over to the next. A blend plays both at once, so it
 * needs one tempo; a handoff fades the first out before the second comes in,
 * which is what unrelated patterns (a station's tracks) need. */
export type TransitionStyle = "blend" | "handoff";

/** A station moves between unrelated tracks: eight seconds out, eight in. */
export const HANDOFF_TRANSITION_CYCLES = 8;

export function buildTransitionCode(
  fromCode: string,
  toCode: string,
  startCycle: number,
  durationCycles: number,
  style: TransitionStyle = "blend",
): string {
  const from = fromCode.trim();
  const to = toCode.trim();
  if (!from || !to) throw new Error("Both transition patterns are required.");
  assertFiniteNumber(startCycle, "transition start");
  assertFiniteNumber(durationCycles, "transition duration");
  if (durationCycles <= 0) {
    throw new Error("Transition duration must be greater than zero.");
  }

  if (style === "blend") {
    return xfadeCode(from, ramp(startCycle, durationCycles), to);
  }
  // xfade holds its left side at full gain until the midpoint and its right
  // side at zero gain at position 0, so two half-range ramps run the fades
  // back to back: the inner one takes `from` to silence over the first half,
  // the outer one raises `to` over the second.
  const half = durationCycles / 2;
  const fadeOut = xfadeCode(from, `${ramp(startCycle, half)} / 2 + 0.5`, "silence");
  return xfadeCode(fadeOut, `${ramp(startCycle + half, half)} / 2`, to);
}

/** A 0..1 ramp over the scheduler's cycle count, clamped outside its span. */
function ramp(startCycle: number, durationCycles: number): string {
  return `Math.max(0, Math.min(1, (cycle - ${startCycle}) / ${durationCycles}))`;
}

function xfadeCode(from: string, position: string, to: string): string {
  return `xfade(\n  (\n${indent(from, 4)}\n  ),\n  signal((cycle) => ${position}),\n  (\n${indent(to, 4)}\n  )\n)`;
}

function indent(code: string, spaces: number): string {
  const prefix = " ".repeat(spaces);
  return code
    .split("\n")
    .map((line) => `${prefix}${line}`)
    .join("\n");
}

function assertFiniteNumber(value: number, label: string): void {
  if (!Number.isFinite(value)) throw new Error(`Invalid ${label}.`);
}

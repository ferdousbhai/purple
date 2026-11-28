/**
 * Plays a queue of sections through unattended: a set an agent queued, or a
 * station from the public feed. The queue holds only code someone already
 * wrote and moves on by the clock; it composes nothing. Whatever else takes
 * the transport (PLAY, STOP, an agent's own play) ends the queue.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { TransitionStyle } from "@purple/core/transitions";
import type { EvalResult, PlaybackState } from "@purple/core/types";

export interface QueueSection {
  code: string;
  title: string;
  durationMs: number;
}

export interface SectionQueue {
  /** A set crossfades at one tempo and holds its last section; a station
   * fades each track out before the next and starts over at the end. */
  kind: "set" | "station";
  label: string;
  sections: readonly QueueSection[];
}

export interface QueuePosition {
  queue: SectionQueue;
  index: number;
  /** When the playing section gives way, in epoch milliseconds; null while
   * the queue has nothing to move on to. */
  endsAt: number | null;
}

/** The part of the transport the queue drives and watches. */
export interface QueueTransport {
  playbackState: PlaybackState;
  activeCode: string;
  play(code: string): Promise<EvalResult>;
  transition(code: string, style?: TransitionStyle): Promise<EvalResult>;
}

const CANCELLED: EvalResult = { ok: false, kind: "cancelled" };

/** Where the queue goes after `index`, or null when it stays put. */
export function nextQueueIndex(queue: SectionQueue, index: number): number | null {
  const count = queue.sections.length;
  if (queue.kind === "station") return count > 1 ? (index + 1) % count : null;
  return index + 1 < count ? index + 1 : null;
}

export function useSectionQueue(transport: QueueTransport) {
  const [position, setPosition] = useState<QueuePosition | null>(null);
  const positionRef = useRef(position);
  positionRef.current = position;
  const transportRef = useRef(transport);
  transportRef.current = transport;
  /** Bumped by every start and clear, so an overtaken call cannot land late. */
  const runRef = useRef(0);
  /** The queue's own transport call is in flight. */
  const busyRef = useRef(false);
  /** What the transport should be playing while the queue is in charge. */
  const expectedCodeRef = useRef("");

  const clear = useCallback(() => {
    runRef.current += 1;
    busyRef.current = false;
    setPosition(null);
  }, []);

  const playSection = useCallback(
    async (
      queue: SectionQueue,
      index: number,
      run: number,
      entry: "cut" | "fade",
    ): Promise<EvalResult> => {
      const section = queue.sections[index];
      if (!section) return CANCELLED;
      busyRef.current = true;
      expectedCodeRef.current = section.code;
      const transport = transportRef.current;
      const result = await (entry === "cut"
        ? transport.play(section.code)
        : transport.transition(
            section.code,
            queue.kind === "station" ? "handoff" : "blend",
          ));
      if (run !== runRef.current) return CANCELLED;
      if (!result.ok) return result;
      busyRef.current = false;
      setPosition({
        queue,
        index,
        endsAt:
          nextQueueIndex(queue, index) === null
            ? null
            : Date.now() + section.durationMs,
      });
      return result;
    },
    [],
  );

  /**
   * Start `queue` at `index`, replacing whatever was queued. A station track
   * is something the listener just picked, so it starts at once; a set blends
   * in from what is playing.
   */
  const start = useCallback(
    async (queue: SectionQueue, index = 0): Promise<EvalResult> => {
      runRef.current += 1;
      const run = runRef.current;
      const result = await playSection(
        queue,
        index,
        run,
        queue.kind === "station" ? "cut" : "fade",
      );
      if (!result.ok && run === runRef.current) clear();
      return result;
    },
    [clear, playSection],
  );

  const advance = useCallback(async () => {
    const from = positionRef.current;
    if (!from || busyRef.current) return;
    const run = runRef.current;
    let index = nextQueueIndex(from.queue, from.index);
    // A section that no longer evaluates is passed over; anything else that
    // stops the handover (a takeover, blocked audio) ends the queue.
    for (let tries = from.queue.sections.length; index !== null && tries > 0; tries--) {
      const result = await playSection(from.queue, index, run, "fade");
      if (result.ok || run !== runRef.current) return;
      if (result.kind !== "evaluation") break;
      index = nextQueueIndex(from.queue, index);
    }
    if (run === runRef.current) clear();
  }, [clear, playSection]);

  /** Add sections to the end of `queue` if it is still the one playing. */
  const append = useCallback(
    (queue: SectionQueue, sections: readonly QueueSection[]) => {
      setPosition((current) => {
        if (!current || current.queue.label !== queue.label || sections.length === 0) {
          return current;
        }
        const grown = {
          ...current.queue,
          sections: [...current.queue.sections, ...sections],
        };
        const playing = grown.sections[current.index];
        return {
          queue: grown,
          index: current.index,
          endsAt: current.endsAt ?? Date.now() + (playing?.durationMs ?? 0),
        };
      });
    },
    [],
  );

  useEffect(() => {
    if (position?.endsAt == null) return;
    const timer = window.setTimeout(
      () => void advance(),
      Math.max(0, position.endsAt - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [advance, position]);

  // Between its own calls the queue expects to find its section playing. Any
  // other state means someone else took the transport, and the queue lets go.
  useEffect(() => {
    if (!position || busyRef.current) return;
    if (
      transport.playbackState !== "playing" ||
      transport.activeCode !== expectedCodeRef.current
    ) {
      clear();
    }
  }, [clear, position, transport.activeCode, transport.playbackState]);

  return { position, start, append, skip: advance, clear };
}

export type SectionQueueControls = ReturnType<typeof useSectionQueue>;

import type { AgentSetSnapshot, AgentTimerSnapshot } from '@purple/core/agent-link'
import { timerMsLeft, type FocusTimer } from '@purple/core/focus-timer'
import type { EvalResult } from '@purple/core/types'
import type { AmbientLayerControls } from '@purple/ui/use-ambient-layers'
import type { FocusTimerControls } from '@purple/ui/use-focus-timer'
import type { QueuePosition, SectionQueueControls } from '@purple/ui/use-section-queue'
import { useEffect, useState } from 'react'
import type { WebPlayback } from './playback'

/** Everything that outlives a route change: the transport, whatever is queued
 * on it, the focus timer, and the background layers. */
export interface StudioSession {
  playback: WebPlayback
  queue: SectionQueueControls
  timer: FocusTimerControls
  layers: AmbientLayerControls
}

/** The wall clock, re-read every second while `ticking`. */
export function useNow(ticking: boolean): number {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!ticking) return
    setNow(Date.now())
    const interval = window.setInterval(() => setNow(Date.now()), 1_000)
    return () => window.clearInterval(interval)
  }, [ticking])
  return now
}

function secondsLeft(endsAt: number, now: number): number {
  return Math.max(0, Math.round((endsAt - now) / 1_000))
}

export function queueSnapshot(
  position: QueuePosition | null,
  now: number,
): AgentSetSnapshot | null {
  const section = position?.queue.sections[position.index]
  if (!position || !section) return null
  return {
    kind: position.queue.kind,
    section: position.index + 1,
    sections: position.queue.sections.length,
    title: section.title,
    secondsLeft: position.endsAt === null ? null : secondsLeft(position.endsAt, now),
  }
}

export function timerSnapshot(
  timer: FocusTimer | null,
  now: number,
): AgentTimerSnapshot | null {
  if (!timer) return null
  return {
    phase: timer.phase,
    running: timer.endsAt !== null,
    secondsLeft: Math.round(timerMsLeft(timer, now) / 1_000),
  }
}

/** Why a play the agent asked for did not happen, in words it can act on. */
export function playFailure(result: Exclude<EvalResult, { ok: true }>): string {
  return result.kind === 'cancelled'
    ? 'Playback was interrupted by another action.'
    : result.error
}

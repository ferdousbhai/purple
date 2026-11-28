import {
  formatClock,
  MAX_PHASE_MINUTES,
  MIN_PHASE_MINUTES,
  timerMsLeft,
} from '@purple/core/focus-timer'
import { AMBIENT_LAYERS } from '@purple/ui/use-ambient-layers'
import { nextQueueIndex } from '@purple/ui/use-section-queue'
import { useEffect, useRef, useState } from 'react'
import { unlockMediaChannel } from '#/lib/media-channel'
import { useNow, type StudioSession } from '#/lib/session'

type Panel = 'timer' | 'layers'

/**
 * The strip under the topbar on every page: the focus timer, whatever set or
 * station is playing through, and the background layers.
 */
export function SessionBar({ session }: { session: StudioSession }) {
  const { queue, timer, layers } = session
  const [panel, setPanel] = useState<Panel | null>(null)
  const barRef = useRef<HTMLElement | null>(null)
  const position = queue.position
  const section = position?.queue.sections[position.index]
  const clock = timer.timer
  const now = useNow(clock?.endsAt != null || position?.endsAt != null)
  const layersOn = Object.values(layers.levels).some((level) => level > 0)

  useEffect(() => {
    if (panel === null) return
    const dismiss = (event: PointerEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent) {
        if (event.key === 'Escape') setPanel(null)
        return
      }
      if (event.target instanceof Node && barRef.current?.contains(event.target)) return
      setPanel(null)
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('keydown', dismiss)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('keydown', dismiss)
    }
  }, [panel])

  const toggle = (next: Panel) => setPanel((open) => (open === next ? null : next))
  const startTimer = () => {
    // The phase chime needs audio a click unlocked, as playback does on iOS.
    unlockMediaChannel()
    timer.start()
  }

  return (
    <section className="session-bar" ref={barRef} aria-label="Session">
      <button
        className={`chrome session-timer ${panel === 'timer' ? 'open' : ''} ${clock?.phase ?? ''}`}
        aria-expanded={panel === 'timer'}
        onClick={() => toggle('timer')}
      >
        {clock
          ? `${clock.phase} ${formatClock(timerMsLeft(clock, now))}`
          : 'TIMER'}
      </button>

      {position && section ? (
        <p className="now-playing">
          <span className="now-label">{position.queue.label}</span>
          <span className="now-title">{section.title}</span>
          <span className="now-count">
            {position.index + 1}/{position.queue.sections.length}
            {position.endsAt === null ? '' : ` · ${formatClock(position.endsAt - now)}`}
          </span>
          <button
            className="chrome"
            disabled={nextQueueIndex(position.queue, position.index) === null}
            onClick={() => void queue.skip()}
          >
            SKIP
          </button>
        </p>
      ) : null}

      <button
        className={`chrome session-layers ${panel === 'layers' ? 'open' : ''} ${layersOn ? 'saved' : ''}`}
        aria-expanded={panel === 'layers'}
        onClick={() => toggle('layers')}
      >
        LAYERS
      </button>

      {panel === 'timer' ? (
        <div className="session-popover timer-popover" role="group" aria-label="Focus timer">
          <p className={`timer-clock ${clock?.phase ?? ''}`}>
            <span>{clock?.phase ?? 'focus'}</span>
            {formatClock(clock ? timerMsLeft(clock, now) : timer.settings.focusMinutes * 60_000)}
          </p>
          <div className="timer-actions">
            {clock?.endsAt != null ? (
              <button className="chrome" onClick={timer.pause}>PAUSE</button>
            ) : (
              <button className="primary" onClick={startTimer}>
                {clock ? 'RESUME' : 'START'}
              </button>
            )}
            <button className="chrome" disabled={!clock} onClick={timer.reset}>RESET</button>
          </div>
          <div className="timer-lengths">
            <PhaseMinutes
              label="FOCUS"
              minutes={timer.settings.focusMinutes}
              onChange={(focusMinutes) =>
                timer.changeSettings({ ...timer.settings, focusMinutes })}
            />
            <PhaseMinutes
              label="BREAK"
              minutes={timer.settings.breakMinutes}
              onChange={(breakMinutes) =>
                timer.changeSettings({ ...timer.settings, breakMinutes })}
            />
          </div>
        </div>
      ) : null}

      {panel === 'layers' ? (
        <div className="session-popover layers-popover" role="group" aria-label="Background layers">
          {AMBIENT_LAYERS.map(({ id, label }) => (
            <label key={id}>
              <span>{label}</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(layers.levels[id] * 100)}
                onChange={(event) => layers.setLevel(id, Number(event.target.value) / 100)}
              />
            </label>
          ))}
          {session.playback.playbackState === 'stopped' && layersOn ? (
            <p className="muted">Layers play under the music. Press PLAY.</p>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}

function PhaseMinutes(props: {
  label: string
  minutes: number
  onChange: (minutes: number) => void
}) {
  return (
    <label>
      <span>{props.label} <small>MIN</small></span>
      <input
        type="number"
        inputMode="numeric"
        min={MIN_PHASE_MINUTES}
        max={MAX_PHASE_MINUTES}
        value={props.minutes}
        onChange={(event) => props.onChange(event.target.valueAsNumber)}
      />
    </label>
  )
}

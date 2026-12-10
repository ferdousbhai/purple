import {
  MAX_PATTERN_LENGTH,
  patternFilename,
  validatePatternTitle,
  validatePatternCode,
} from '@purple/core/pattern'
import { SHOWCASE_PATTERNS, type ShowcasePattern } from '@purple/core/showcase-patterns'
import { isShareId, type SharedPattern } from '@purple/core/shared-pattern'
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { AgentCard } from './agent-card'
import { InternalLink, type NavigateInApp } from './internal-link'
import { PlayingCode } from './playing-code'
import {
  loadSessionPattern,
  flushSessionPattern,
  removePattern,
  saveSessionPattern,
  sharedLibraryId,
  uniquePatternTitle,
  upsertPattern,
  usePatterns,
} from '#/lib/patterns'
import { answerStudioPings } from '#/lib/studio-presence'
import {
  agentLinkSocketUrl,
  loadAgentLinkSettings,
  type AgentLinkSettings,
} from '#/lib/agent-link-storage'
import { PurpleMark } from '@purple/ui/purple-mark'
import { useAgentLink, type AgentLinkHandlers } from '@purple/ui/use-agent-link'
import { useWebMcpTools } from '@purple/ui/use-web-mcp'
import { AudioVisualizer } from '@purple/ui/audio-visualizer'
import { hasUnappliedEditorChanges, isTransportActive } from '@purple/ui/use-playback'
import type { PatternEditorProps } from '@purple/ui/pattern-editor'
import type { WebPlayback } from '#/lib/playback'
import {
  playFailure,
  queueSnapshot,
  timerSnapshot,
  type StudioSession,
} from '#/lib/session'
import { SessionBar } from './session-bar'
import { useFeedbackDialog } from './use-feedback-dialog'

const loadPatternEditor = () => import('@purple/ui/pattern-editor')
const PatternEditor = lazy(async () => {
  const editor = await loadPatternEditor()
  return { default: editor.PatternEditor }
})
const ShareDialog = lazy(async () => {
  const share = await import('./share-dialog')
  return { default: share.ShareDialog }
})

const LIBRARY_WRITE_ERROR =
  'This browser could not update the library. Allow site data and try again.'

function DeferredPatternEditor(props: PatternEditorProps) {
  const [active, setActive] = useState(false)
  const clickCoordsRef = useRef<{ x: number; y: number } | null>(null)
  const prefetch = () => {
    void loadPatternEditor()
  }
  const activate = (coords: { x: number; y: number } | null = null) => {
    clickCoordsRef.current = coords
    setActive(true)
  }

  const previewProps = {
    'aria-label': 'Pattern code',
    className: 'editor-loading',
    tabIndex: 0,
    onPointerEnter: prefetch,
    onPointerDown: (event: ReactPointerEvent<HTMLPreElement>) =>
      activate({ x: event.clientX, y: event.clientY }),
    onFocus: () => activate(),
  }
  const preview = props.playbackHighlightActive ? (
    <PlayingCode
      {...previewProps}
      code={props.code}
      getActiveSourceRanges={props.getActiveSourceRanges}
    />
  ) : (
    <pre {...previewProps}>{props.code}</pre>
  )
  if (!active) return preview
  return (
    <Suspense fallback={preview}>
      <PatternEditor
        {...props}
        autoFocus
        initialCursorCoords={clickCoordsRef.current}
      />
    </Suspense>
  )
}

interface PurpleStudioProps {
  focusOnMount?: boolean
  navigate?: NavigateInApp
  /** Owned by the route so audio survives navigation between pages. */
  session: StudioSession
  sharedPattern?: SharedPattern
}

export function PurpleStudio({
  focusOnMount,
  navigate,
  session,
  sharedPattern,
}: PurpleStudioProps) {
  const { playback, queue } = session
  const [agentLink] = useState<AgentLinkSettings>(loadAgentLinkSettings)
  // The pairing panel is the whole session pane. It steps aside once an agent
  // is actually driving the tab, and the topbar badge brings it back.
  const isPhoneWidth = usePhoneWidth()
  const [agentPanelOpen, setAgentPanelOpen] = useState(() => !isPhoneWidth)
  const [libraryOpen, setLibraryOpen] = useState(false)
  const feedback = useFeedbackDialog(playback.error)
  const [shareOpen, setShareOpen] = useState(false)
  const [libraryWasCleared, setLibraryWasCleared] = useState(false)
  const [patternStorageError, setPatternStorageError] = useState<string | null>(null)
  const [initialPattern] = useState(() => loadInitialPattern(sharedPattern))
  const [code, setCode] = useState(initialPattern.code)
  const [customTitle, setCustomTitle] = useState(initialPattern.customTitle)
  const [shareId, setShareId] = useState<string | null>(initialPattern.shareId)
  const [originShareId, setOriginShareId] = useState<string | null>(
    initialPattern.originShareId,
  )
  const savedPatterns = usePatterns()
  const mainRef = useRef<HTMLElement | null>(null)
  const libraryRef = useRef<HTMLElement | null>(null)
  const libraryButtonRef = useRef<HTMLButtonElement | null>(null)
  const editorHasUnappliedChanges = hasUnappliedEditorChanges(
    playback.playbackState,
    code,
    playback.activeCode,
  )
  const commitCode = useCallback((nextCode: string) => {
    setCode(nextCode)
    setShareId(null)
  }, [])
  const commitCustomTitle = useCallback((nextTitle: string | null) => {
    setCustomTitle(nextTitle)
    setShareId(null)
  }, [])

  useEffect(() => {
    saveSessionPattern({
      code,
      customTitle,
      shareId: shareId ?? undefined,
      originShareId: originShareId ?? undefined,
    })
  }, [code, customTitle, shareId, originShareId])

  useEffect(() => {
    const flushWhenHidden = () => {
      if (document.hidden) flushSessionPattern()
    }
    document.addEventListener('visibilitychange', flushWhenHidden)
    window.addEventListener('pagehide', flushSessionPattern)
    return () => {
      document.removeEventListener('visibilitychange', flushWhenHidden)
      window.removeEventListener('pagehide', flushSessionPattern)
      flushSessionPattern()
    }
  }, [])

  const title = customTitle ?? 'Untitled Pattern'
  const patternName = title.trim() || 'Untitled Pattern'
  const patternIsSavable = validatePatternCode(code) !== null

  // The agent can send set_pattern and play back to back, faster than React
  // re-renders the handler closures; refs keep the served code current.
  const codeRef = useRef(code)
  codeRef.current = code
  const patternNameRef = useRef(patternName)
  patternNameRef.current = patternName
  /** The queued-set section the editor last loaded, while it is following. */
  const followedCodeRef = useRef<string | null>(null)
  // One set of handlers serves the relay link and the page's WebMCP tools.
  const agentHandlers: AgentLinkHandlers = {
    getSession: () => ({
      code: codeRef.current,
      title: patternNameRef.current,
      playbackState: playback.playbackState,
      playbackError: playback.error,
      set: queueSnapshot(queue.position, Date.now()),
      timer: timerSnapshot(session.timer.timer, Date.now()),
    }),
    setPattern: async (rawCode, rawTitle) => {
      const nextCode = validatePatternCode(rawCode)
      if (!nextCode) {
        throw new Error(
          `The pattern must be non-empty and at most ${MAX_PATTERN_LENGTH} characters.`,
        )
      }
      // Null means the engine has not initialized yet (no click so far);
      // the pattern lands unaudited and play-time errors stay the net.
      const problems = await playback.validatePattern(nextCode)
      if (problems !== null && problems.length > 0) {
        const { describeValidationProblem } = await import('@purple/core/validation')
        return {
          committed: false,
          problems: problems.map(describeValidationProblem),
        }
      }
      codeRef.current = nextCode
      commitCode(nextCode)
      if (rawTitle !== null) {
        const nextTitle = validatePatternTitle(rawTitle)
        if (nextTitle) commitCustomTitle(nextTitle)
      }
      return { committed: true }
    },
    queueSet: async (sections) => {
      const foundBySection: Array<{ index: number; problems: NonNullable<Awaited<ReturnType<typeof playback.validatePattern>>> }> = []
      for (const [index, section] of sections.entries()) {
        // Null means the engine is not up yet; play-time errors stay the net.
        const found = await playback.validatePattern(section.code)
        if (found && found.length > 0) foundBySection.push({ index, problems: found })
      }
      if (foundBySection.length > 0) {
        const { describeValidationProblem } = await import('@purple/core/validation')
        return {
          queued: false,
          problems: foundBySection.flatMap(({ index, problems }) =>
            problems.map((problem) => `Section ${index + 1}: ${describeValidationProblem(problem)}`),
          ),
        }
      }
      const opening = sections[0]
      if (opening) {
        // Show the set's opening at once; the rest follow as they come in.
        followedCodeRef.current = opening.code
        codeRef.current = opening.code
        commitCode(opening.code)
      }
      const result = await queue.start({
        kind: 'set',
        label: 'SET',
        sections: sections.map((section, index) => ({
          code: section.code,
          title: section.title ?? `Section ${index + 1}`,
          durationMs: section.minutes * 60_000,
        })),
      })
      if (!result.ok) throw new Error(playFailure(result))
      return {
        queued: true,
        sections: sections.length,
        minutes: sections.reduce((total, section) => total + section.minutes, 0),
      }
    },
    play: async () => {
      const result = await playback.transition(codeRef.current)
      return result.ok ? { ok: true } : { ok: false, error: playFailure(result) }
    },
    stop: () => playback.stop(),
  }
  const agentLinked = useAgentLink({
    url: agentLinkSocketUrl(agentLink),
    handlers: agentHandlers,
  })
  useWebMcpTools(agentHandlers)
  // Lets an Allow page in this browser see that a studio tab is already open.
  useEffect(() => answerStudioPings(), [])

  useEffect(() => {
    // Setup is done the moment an agent answers, so hand the room back to the
    // editor. Reopening stays a deliberate click on the topbar badge.
    if (agentLinked) setAgentPanelOpen(false)
  }, [agentLinked])

  // The editor follows a queued set section by section, so every one can be
  // read, edited and saved; an edit the listener has not applied stops it.
  const setSection = queue.position?.queue.kind === 'set'
    ? queue.position.queue.sections[queue.position.index]
    : undefined
  useEffect(() => {
    if (!setSection) {
      followedCodeRef.current = null
      return
    }
    const followed = followedCodeRef.current
    if (followed !== null && codeRef.current !== followed) return
    followedCodeRef.current = setSection.code
    codeRef.current = setSection.code
    commitCode(setSection.code)
    commitCustomTitle(setSection.title)
    setOriginShareId(null)
    syncSharedPatternUrl(null)
  }, [commitCode, commitCustomTitle, setSection])

  const libraryPattern = savedPatterns.find(
    (pattern) =>
      (shareId !== null && pattern.shareId === shareId) ||
      (pattern.title === patternName && pattern.code === code),
  )
  const currentPatternSaved = libraryPattern !== undefined

  const toggleSavedPattern = () => {
    if (!patternIsSavable) return
    const targetShareId = shareId
    let persisted = true
    if (libraryPattern) {
      persisted = removePattern(libraryPattern.id)
    } else {
      const now = Date.now()
      const savedTitle = uniquePatternTitle(patternName, savedPatterns)
      persisted = upsertPattern({
        id: targetShareId ? sharedLibraryId(targetShareId) : crypto.randomUUID(),
        title: savedTitle,
        code,
        shareId: targetShareId ?? undefined,
        createdAt: now,
        updatedAt: now,
      })
      if (!targetShareId && savedTitle !== patternName) {
        commitCustomTitle(savedTitle)
      }
    }
    if (!persisted) {
      setPatternStorageError(LIBRARY_WRITE_ERROR)
      return
    }
    setPatternStorageError(null)
    setLibraryWasCleared(false)
  }

  const applyShareIdentity = (id: string | null) => {
    setShareId(id)
    setOriginShareId(id)
    syncSharedPatternUrl(id)
  }

  const acceptSharedPattern = (id: string, sharedTitle: string) => {
    const libraryUpdated = !libraryPattern || upsertPattern({
      ...libraryPattern,
      title: sharedTitle,
      shareId: id,
    })
    commitCustomTitle(sharedTitle)
    applyShareIdentity(id)
    if (!libraryUpdated) {
      setPatternStorageError(
        'The pattern was published, but this browser could not update its library copy.',
      )
      return
    }
    setPatternStorageError(null)
  }

  const loadLibraryPattern = (pattern: {
    title: string
    code: string
    shareId?: string
  }) => {
    commitCode(pattern.code)
    commitCustomTitle(pattern.title)
    applyShareIdentity(pattern.shareId ?? null)
    setPatternStorageError(null)
    setLibraryOpen(false)
  }

  const exportPattern = () => {
    const url = URL.createObjectURL(new Blob([`${code.trim()}\n`], { type: 'text/plain' }))
    const link = document.createElement('a')
    link.href = url
    link.download = patternFilename(title)
    document.body.appendChild(link)
    link.click()
    link.remove()
    // Revoking synchronously aborts the still-pending download outside Chromium.
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }

  const playCurrentPattern = () => {
    void playback.play(code)
  }

  const togglePlayback = () => {
    if (isTransportActive(playback.playbackState)) playback.stop()
    else playCurrentPattern()
  }

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return
      if (event.key === '.') {
        event.preventDefault()
        playback.stop()
      } else if (
        event.key === 'Enter' &&
        !(event.target instanceof Element && event.target.closest('dialog, .cm-editor'))
      ) {
        event.preventDefault()
        void playback.play(codeRef.current)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [playback.play, playback.stop])

  useEffect(() => {
    if (!libraryOpen) return
    // pointerdown, not click: the popover should close before whatever is
    // underneath reacts. The LIBRARY button is excluded so its own click
    // stays a toggle instead of close-then-reopen.
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Node)) return
      if (libraryRef.current?.contains(target)) return
      if (libraryButtonRef.current?.contains(target)) return
      setLibraryOpen(false)
    }
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setLibraryOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [libraryOpen])

  const audible =
    playback.playbackState === 'playing' || playback.playbackState === 'transitioning'

  useEffect(() => {
    if (focusOnMount) mainRef.current?.focus({ preventScroll: true })
  }, [focusOnMount])

  return (
    <main
      className="studio-shell"
      ref={mainRef}
      tabIndex={focusOnMount ? -1 : undefined}
    >
      <header className="topbar">
        <div className="brand">
          <PurpleMark className="brand-mark" />
          <span className="brand-name">PURPLE</span>
        </div>
        <div className="topbar-actions">
          <InternalLink
            className="chrome patterns-link"
            href="/patterns"
            navigate={navigate}
          >
            PATTERNS
          </InternalLink>
          <a
            className="chrome source-link"
            href="https://github.com/ferdousbhai/purple"
            rel="noreferrer"
            target="_blank"
          >
            SOURCE
          </a>
          <a
            className="chrome source-link"
            href="https://opencollective.com/tidalcycles"
            rel="noreferrer"
            target="_blank"
            title="Purple runs on Strudel. Support its developers on Open Collective."
          >
            ♥ STRUDEL
          </a>
          <button
            className="chrome feedback-trigger"
            aria-haspopup="dialog"
            onClick={() => {
              setLibraryOpen(false)
              feedback.open()
            }}
          >
            FEEDBACK
          </button>
          <button
            ref={libraryButtonRef}
            className={`chrome ${libraryOpen ? 'open' : ''}`}
            aria-expanded={libraryOpen}
            aria-haspopup="true"
            onClick={() => setLibraryOpen((open) => !open)}
          >
            LIBRARY
          </button>
          <button
            className={`chrome agent-badge ${agentPanelOpen ? 'open' : ''}`}
            aria-expanded={agentPanelOpen}
            title={
              agentLinked
                ? 'Your agent is driving this tab. Click for the link.'
                : 'No agent yet. Click for the link.'
            }
            onClick={() => setAgentPanelOpen((open) => !open)}
          >
            AGENT
            <span
              className={`agent-dot ${agentLinked ? 'linked' : ''}`}
              aria-hidden="true"
            />
            <span className="sr-only">{agentLinked ? ' linked' : ' waiting'}</span>
          </button>
        </div>
      </header>

      <SessionBar session={session} />
      {feedback.dialog}

      {shareOpen ? (
        <Suspense fallback={null}>
          <ShareDialog
            code={code}
            existingId={shareId}
            navigate={navigate}
            republish={shareId === null && originShareId !== null}
            title={patternName}
            onClose={() => setShareOpen(false)}
            onShared={acceptSharedPattern}
          />
        </Suspense>
      ) : null}

      {libraryOpen ? (
        <section className="library-popover" ref={libraryRef} aria-label="Pattern library">
          <header className="library-head">
            <span>LIBRARY</span>
            <span className="library-count">
              {savedPatterns.length === 1 ? '1 PATTERN' : `${savedPatterns.length} PATTERNS`}
            </span>
          </header>
          {savedPatterns.length === 0 ? (
            <p className="muted" role={libraryWasCleared ? 'status' : undefined}>
              {libraryWasCleared
                ? 'Library is clean. No saved patterns.'
                : 'Nothing saved yet. SAVE keeps a pattern in this browser.'}
            </p>
          ) : (
            [...savedPatterns]
              .sort((a, b) => b.updatedAt - a.updatedAt)
              .map((pattern) => (
                <div key={pattern.id} className="library-row">
                  <button onClick={() => loadLibraryPattern(pattern)}>
                    {pattern.title}
                  </button>
                  <button
                    className="delete"
                    aria-label={`Delete ${pattern.title}`}
                    onClick={() => {
                      if (!window.confirm(`Delete “${pattern.title}” from this browser?`)) return
                      if (!removePattern(pattern.id)) {
                        setPatternStorageError(LIBRARY_WRITE_ERROR)
                        return
                      }
                      setPatternStorageError(null)
                      if (savedPatterns.length === 1) setLibraryWasCleared(true)
                    }}
                  >
                    ×
                  </button>
                </div>
              ))
          )}
        </section>
      ) : null}

      <div className={`studio-grid ${agentPanelOpen ? '' : 'editor-only'}`}>
        <section className="editor-pane">
          <div className="editor-bar">
            <input
              className="title-input"
              aria-label="Pattern title"
              name="pattern-title"
              value={title}
              onChange={(event) => commitCustomTitle(event.target.value)}
              maxLength={60}
            />
            <button
              className={`chrome ${currentPatternSaved ? 'saved' : ''}`}
              disabled={!patternIsSavable}
              onClick={toggleSavedPattern}
              title={
                currentPatternSaved
                  ? 'Remove from this browser’s library'
                  : 'Save to this browser’s library'
              }
            >
              <span aria-live="polite">{currentPatternSaved ? 'SAVED' : 'SAVE'}</span>
            </button>
            <button
              className={`chrome ${shareId ? 'saved' : ''}`}
              disabled={!patternIsSavable}
              title={
                shareId
                  ? 'This pattern is published. Click for the link.'
                  : originShareId
                    ? 'Publish a new public copy of this pattern.'
                    : 'Publish to the public gallery'
              }
              onClick={() => setShareOpen(true)}
            >
              <span aria-live="polite">{shareId ? 'SHARED' : 'SHARE'}</span>
            </button>
            <button className="chrome export" onClick={exportPattern}>
              EXPORT
            </button>
            {editorHasUnappliedChanges ? (
              <button
                className="chrome apply-changes"
                aria-label="Apply editor changes to playback (Ctrl+Enter)"
                title="Apply editor changes (Ctrl+Enter)"
                onClick={playCurrentPattern}
              >
                APPLY
              </button>
            ) : null}
            <button
              className={`transport ${audible || playback.playbackState === 'loading' ? 'stop' : 'start'}`}
              onClick={togglePlayback}
            >
              {transportLabel(playback.playbackState)}
            </button>
          </div>

          <div className="editor-surface">
            <DeferredPatternEditor
              code={code}
              playbackHighlightActive={
                playback.playbackState === 'playing' &&
                code === playback.activeCode
              }
              getActiveSourceRanges={playback.getActiveSourceRanges}
              onCodeChange={commitCode}
              // Strudel convention: Mod+Enter always (re-)evaluates, so a live
              // edit mid-playback picks up the new pattern instead of stopping.
              onEvaluate={playCurrentPattern}
            />
          </div>

          <AudioVisualizer active={audible} getAnalyser={playback.getOutputAnalyser} />

          {playback.error ? <p className="error" role="alert">{playback.error}</p> : null}
          {patternStorageError ? (
            <p className="error" role="alert">{patternStorageError}</p>
          ) : null}
        </section>

        {agentPanelOpen ? (
          <AgentCard
            code={agentLink.code}
            linked={agentLinked}
            mobile={isPhoneWidth}
            onClose={() => setAgentPanelOpen(false)}
          />
        ) : null}
      </div>
    </main>
  )
}

/** Mirrors the stylesheet's phone tier, where the editor wraps long lines. */
function usePhoneWidth(): boolean {
  const [isPhone, setIsPhone] = useState(
    () => window.matchMedia('(max-width: 560px)').matches,
  )
  useEffect(() => {
    const media = window.matchMedia('(max-width: 560px)')
    const update = () => setIsPhone(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  return isPhone
}

function loadInitialPattern(sharedPattern?: SharedPattern) {
  const restored = loadSessionPattern()
  if (sharedPattern) {
    if (
      restored
      && (restored.shareId === sharedPattern.id
        || restored.originShareId === sharedPattern.id)
    ) {
      return fromSession(restored, sharedPattern.id)
    }
    return workingPattern(sharedPattern.code, sharedPattern.title, sharedPattern.id)
  }
  if (restored) return fromSession(restored, null)
  const starter = randomStarter()
  return workingPattern(starter.code, starter.title, null)
}

function fromSession(
  restored: NonNullable<ReturnType<typeof loadSessionPattern>>,
  originFallback: string | null,
) {
  return workingPattern(
    restored.code,
    restored.customTitle,
    restored.shareId ?? null,
    restored.originShareId ?? restored.shareId ?? originFallback,
  )
}

function workingPattern(
  code: string,
  customTitle: string | null,
  shareId: string | null,
  originShareId: string | null = shareId,
) {
  return { code, customTitle, shareId, originShareId }
}

function randomStarter(): ShowcasePattern {
  const random = crypto.getRandomValues(new Uint32Array(1))[0]
  return SHOWCASE_PATTERNS[random % SHOWCASE_PATTERNS.length]
}

function transportLabel(state: WebPlayback['playbackState']): string {
  return isTransportActive(state) ? '■ STOP' : '▶ PLAY'
}

/** Put the share link in the address bar, or clear it, without remounting the studio. */
function syncSharedPatternUrl(id: string | null): void {
  if (window.location.pathname !== '/') return
  if (id !== null && !isShareId(id)) return
  const url = new URL(window.location.href)
  if (id) url.searchParams.set('s', id)
  else url.searchParams.delete('s')
  const next = `${url.pathname}${url.search}`
  const current = `${window.location.pathname}${window.location.search}`
  if (next !== current) window.history.replaceState(window.history.state, '', next)
  document.title = id
    ? 'Shared Strudel Pattern | Purple'
    : 'Purple: AI Music Production with Strudel'
}

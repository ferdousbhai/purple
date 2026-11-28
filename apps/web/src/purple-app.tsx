import { isShareId, type SharedPattern } from '@purple/core/shared-pattern'
import { formatClock, timerMsLeft, type FocusTimer } from '@purple/core/focus-timer'
import { useAmbientLayers } from '@purple/ui/use-ambient-layers'
import { useFocusTimer } from '@purple/ui/use-focus-timer'
import { isTransportActive, usePlayback } from '@purple/ui/use-playback'
import { useSectionQueue } from '@purple/ui/use-section-queue'
import {
  lazy,
  Suspense,
  type ReactNode,
  useCallback,
  useEffect,
  useState,
} from 'react'
import { InternalLink, type NavigateInApp } from '#/components/internal-link'
import { WEB_AUDIO_OPTIONS } from '#/lib/playback'
import { useNow, type StudioSession } from '#/lib/session'
import { fetchSharedPattern } from '#/lib/public-patterns'

const PurpleStudio = lazy(async () => {
  const studio = await import('#/components/purple-studio')
  return { default: studio.PurpleStudio }
})
const PatternsPage = lazy(async () => {
  const patterns = await import('#/components/patterns-page')
  return { default: patterns.PatternsPage }
})
const AgentAuthorize = lazy(async () => {
  const authorize = await import('#/components/agent-authorize')
  return { default: authorize.AgentAuthorize }
})

function StudioRoute(props: {
  id: string | null
  navigate: NavigateInApp
  session: StudioSession
}) {
  const { id } = props
  const [pattern, setPattern] = useState<SharedPattern | null>(null)
  const [error, setError] = useState<string | null>(
    id && !isShareId(id) ? 'That shared pattern link is invalid.' : null,
  )

  useEffect(() => {
    if (!id || !isShareId(id)) return
    const controller = new AbortController()
    void fetchSharedPattern(id, controller.signal)
      .then(setPattern)
      .catch((reason: Error) => {
        if (reason.name === 'AbortError') return
        setError('That shared pattern could not be found.')
      })
    return () => controller.abort()
  }, [id])

  if (error) {
    return (
      <RouteMessage message={error}>
        <InternalLink href="/patterns" navigate={props.navigate}>
          Browse public patterns
        </InternalLink>
      </RouteMessage>
    )
  }
  if (id && !pattern) {
    return <BootShell label="LOADING PATTERN…" />
  }
  return (
    <Suspense fallback={<BootShell label="LOADING STUDIO…" />}>
      <PurpleStudio
        focusOnMount
        navigate={props.navigate}
        session={props.session}
        sharedPattern={pattern ?? undefined}
      />
    </Suspense>
  )
}

function BootShell(props: { label: string }) {
  return (
    <main autoFocus className="boot-shell" tabIndex={-1}>
      {props.label}
    </main>
  )
}

function RouteMessage(props: { children?: ReactNode; message: string }) {
  return (
    <main autoFocus className="route-message" tabIndex={-1}>
      <h1>PURPLE</h1>
      <p role="alert">{props.message}</p>
      {props.children}
    </main>
  )
}

interface BrowserRoute {
  href: string
  pathname: string
  search: string
}

function currentBrowserRoute(): BrowserRoute {
  return {
    href: `${window.location.pathname}${window.location.search}`,
    pathname: window.location.pathname,
    search: window.location.search,
  }
}

function AppRoute(props: {
  navigate: NavigateInApp
  session: StudioSession
  route: BrowserRoute
}) {
  if (props.route.pathname === '/') {
    const id = new URLSearchParams(props.route.search).get('s')
    return (
      <StudioRoute
        id={id}
        key={props.route.href}
        navigate={props.navigate}
        session={props.session}
      />
    )
  }
  if (props.route.pathname === '/authorize') {
    return (
      <Suspense fallback={<BootShell label="LOADING…" />}>
        <AgentAuthorize search={props.route.search} />
      </Suspense>
    )
  }
  if (props.route.pathname === '/patterns') {
    return (
      <Suspense fallback={<BootShell label="LOADING PATTERNS…" />}>
        <PatternsPage
          focusOnMount
          navigate={props.navigate}
          session={props.session}
        />
      </Suspense>
    )
  }
  return (
    <RouteMessage message="This page does not exist.">
      <InternalLink href="/" navigate={props.navigate}>
        Return to the studio
      </InternalLink>
    </RouteMessage>
  )
}

export function PurpleApp() {
  const playback = usePlayback(WEB_AUDIO_OPTIONS)
  const session: StudioSession = {
    playback,
    queue: useSectionQueue(playback),
    timer: useFocusTimer(),
    layers: useAmbientLayers({
      audible: isTransportActive(playback.playbackState),
      getAudioContext: playback.getAudioContext,
    }),
  }
  const [route, setRoute] = useState(currentBrowserRoute)
  const navigate = useCallback<NavigateInApp>((href) => {
    const destination = new URL(href, window.location.origin)
    if (destination.origin !== window.location.origin) {
      window.location.assign(destination)
      return
    }
    const nextHref = `${destination.pathname}${destination.search}`
    if (nextHref !== `${window.location.pathname}${window.location.search}`) {
      window.history.pushState(null, '', nextHref)
    }
    setRoute(currentBrowserRoute())
    window.scrollTo({ top: 0 })
  }, [])

  useEffect(() => {
    const updateRoute = () => setRoute(currentBrowserRoute())
    window.addEventListener('popstate', updateRoute)
    return () => window.removeEventListener('popstate', updateRoute)
  }, [])

  const routeLabel = browserRouteLabel(route)

  return (
    <>
      <span className="sr-only" role="status">{routeLabel}</span>
      <TabTitle timer={session.timer.timer} title={browserRouteTitle(route)} />
      <AppRoute navigate={navigate} session={session} route={route} />
    </>
  )
}

/** The tab title, led by the focus clock while it runs so it reads from another tab. */
function TabTitle(props: { timer: FocusTimer | null; title: string }) {
  const running = props.timer?.endsAt != null
  const now = useNow(running)
  const title = props.timer && running
    ? `${formatClock(timerMsLeft(props.timer, now))} ${props.timer.phase.toUpperCase()} | Purple`
    : props.title
  useEffect(() => {
    document.title = title
  }, [title])
  return null
}

function browserRouteLabel(route: BrowserRoute): string {
  if (route.pathname === '/') {
    return new URLSearchParams(route.search).has('s')
      ? 'Shared pattern in Purple studio'
      : 'Purple studio'
  }
  if (route.pathname === '/patterns') return 'Public patterns'
  if (route.pathname === '/authorize') return 'Approve an agent'
  return 'Page not found'
}

function browserRouteTitle(route: BrowserRoute): string {
  if (route.pathname === '/') {
    return new URLSearchParams(route.search).has('s')
      ? 'Shared Strudel Pattern | Purple'
      : 'Purple: AI Music Production with Strudel'
  }
  if (route.pathname === '/patterns') return 'Public Strudel Patterns | Purple'
  if (route.pathname === '/authorize') return 'Approve an Agent | Purple'
  return 'Page Not Found | Purple'
}

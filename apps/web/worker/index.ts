import { secureDocument } from './security-headers'
import {
  agentLinkCodeFromPath,
  handleAgentLinkUpgrade,
  handleMcpRequest,
} from './agent-relay'
import { agentGuide, agentGuideFull, connectGuide } from '@purple/core/agent-tools'
import { handleFeedbackRequest } from './feedback'
import { textResponse } from './http'
import {
  AUTHORIZE_PATH,
  bearerPairingCode,
  handleOAuthRequest,
  isOAuthPath,
  MCP_PATH,
  unauthorizedResponse,
} from './oauth'
import type { SharedPatternPage } from '@purple/core/shared-pattern'
import {
  handlePatternRequest,
  loadInitialPatternsPage,
  type InitialPatternsResult,
} from './patterns'

export { AgentLinkSession } from './agent-relay'

const FEEDBACK_PATH = '/api/feedback'
const AGENT_GUIDE_PATH = '/llms.txt'
const AGENT_GUIDE_FULL_PATH = '/llms-full.txt'
const MCP_PREFIX = '/mcp/'
const LINK_PREFIX = '/link/'
const CANONICAL_HOST = 'soundspurple.com'
const WWW_HOST = `www.${CANONICAL_HOST}`
const STUDIO_PATH = '/'
const PATTERNS_PATH = '/patterns'
/** Client-rendered routes served from the studio entry HTML. */
const APP_ROUTES = new Set([PATTERNS_PATH, AUTHORIZE_PATH])
const STUDIO_PRELOAD_SELECTOR = 'link[data-purple-studio-preload]'
const ROUTE_PRELOAD_MARKERS = [
  [PATTERNS_PATH, 'data-purple-patterns-preload'],
  [AUTHORIZE_PATH, 'data-purple-authorize-preload'],
] as const
const PATTERNS_DESCRIPTION =
  'Browse, play, save, and remix public Strudel patterns made with Purple. Listening needs nothing but a browser.'

const PUBLIC_DOC_CACHE_HEADERS = {
  'Cache-Control': 'public, max-age=3600',
}

type AssetFetcher = Pick<Fetcher, 'fetch'>
type HtmlTransformer = (
  response: Response,
  pathname: string,
  initialPatternsJson?: string | null,
) => Response
type InitialPatternsLoader = (request: Request) => Promise<InitialPatternsResult | null>
export default {
  async fetch(request, env): Promise<Response> {
    const redirect = redirectToCanonicalOrigin(request)
    if (redirect) return redirect

    const url = new URL(request.url)
    if (url.pathname === MCP_PATH) {
      // The OAuth endpoint: a bearer token carries the pairing code. Anything
      // else is an agent that has not authorized yet, or a person reading.
      if (request.method !== 'POST') return handleMcpRequest(request, env, null)
      const code = await bearerPairingCode(request, env)
      return code === null
        ? unauthorizedResponse(request)
        : handleMcpRequest(request, env, code)
    }
    if (url.pathname.startsWith(MCP_PREFIX)) {
      return handleMcpRequest(
        request,
        env,
        agentLinkCodeFromPath(url.pathname, MCP_PREFIX),
      )
    }
    if (
      isOAuthPath(url.pathname) &&
      !(
        url.pathname === AUTHORIZE_PATH &&
        (request.method === 'GET' || request.method === 'HEAD')
      )
    ) {
      return handleOAuthRequest(request, env)
    }
    if (url.pathname.startsWith(LINK_PREFIX)) {
      return handleAgentLinkUpgrade(
        request,
        env,
        agentLinkCodeFromPath(url.pathname, LINK_PREFIX),
      )
    }
    if (url.pathname === '/connect/guide') {
      return textResponse(connectGuide(url.origin), 200, PUBLIC_DOC_CACHE_HEADERS)
    }
    if (url.pathname === AGENT_GUIDE_PATH) {
      return textResponse(agentGuide(url.origin), 200, PUBLIC_DOC_CACHE_HEADERS)
    }
    if (url.pathname === AGENT_GUIDE_FULL_PATH) {
      return textResponse(agentGuideFull(url.origin), 200, PUBLIC_DOC_CACHE_HEADERS)
    }
    if (url.pathname === FEEDBACK_PATH) {
      return handleFeedbackRequest(request, env)
    }
    if (url.pathname.startsWith('/api/')) {
      return handlePatternRequest(request, env)
    }
    return secureDocument(
      await handleAssetRequest(
        request,
        env.ASSETS,
        rewriteRoutePreloads,
        (req) => loadInitialPatternsPage(req, env.PATTERNS_DB).catch(() => null),
      ),
    )
  },
} satisfies ExportedHandler<Env>

export async function handleAssetRequest(
  request: Request,
  assets: AssetFetcher,
  rewriteRouteHtml: HtmlTransformer = rewriteRoutePreloads,
  loadInitialPatterns?: InitialPatternsLoader,
): Promise<Response> {
  const pathname = new URL(request.url).pathname
  if (
    APP_ROUTES.has(pathname) &&
    (request.method === 'GET' || request.method === 'HEAD')
  ) {
    const entryUrl = new URL(STUDIO_PATH, request.url)
    const shouldPreloadPatterns =
      pathname === PATTERNS_PATH && request.method === 'GET' && loadInitialPatterns !== undefined
    const [response, initialPatterns] = await Promise.all([
      assets.fetch(spaEntryRequest(request, entryUrl)),
      shouldPreloadPatterns ? loadInitialPatterns(request) : Promise.resolve(null),
    ])
    const routeHtml = uncacheableRouteHtml(response, initialPatterns?.setCookie)
    return request.method === 'GET' &&
      (response.headers.get('Content-Type') ?? '').toLowerCase().startsWith('text/html')
      ? rewriteRouteHtml(
          routeHtml,
          pathname,
          initialPatterns ? serializeJsonForScript(initialPatterns.page) : null,
        )
      : routeHtml
  }
  return assets.fetch(request)
}

function spaEntryRequest(request: Request, entryUrl: URL): Request {
  const headers = new Headers(request.headers)
  for (const name of [
    'If-Match',
    'If-None-Match',
    'If-Modified-Since',
    'If-Unmodified-Since',
    'If-Range',
    'Range',
  ]) {
    headers.delete(name)
  }
  return new Request(entryUrl, { headers, method: request.method })
}

function uncacheableRouteHtml(response: Response, setCookie?: string): Response {
  const headers = new Headers(response.headers)
  for (const name of [
    'Accept-Ranges',
    'Content-Length',
    'Content-Range',
    'ETag',
    'Last-Modified',
  ]) {
    headers.delete(name)
  }
  headers.set('Cache-Control', 'no-store')
  if (setCookie) headers.append('Set-Cookie', setCookie)
  return new Response(response.body, {
    headers,
    status: response.status,
    statusText: response.statusText,
  })
}

function rewriteRoutePreloads(
  response: Response,
  pathname: string,
  initialPatternsJson: string | null = null,
): Response {
  const rewriter = new HTMLRewriter()
    .on(STUDIO_PRELOAD_SELECTOR, {
      element(element) {
        element.remove()
      },
    })
  for (const [routePath, attribute] of ROUTE_PRELOAD_MARKERS) {
    rewriter.on(`template[${attribute}]`, {
      element(element) {
        const href = element.getAttribute(attribute) ?? ''
        if (pathname !== routePath || !isScriptAssetPath(href)) {
          element.remove()
          return
        }
        element.replace(
          `<link rel="modulepreload" crossorigin href="${href}" ${attribute}>`,
          { html: true },
        )
      },
    })
  }
  if (initialPatternsJson) {
    rewriter.on('head', {
      element(element) {
        element.append(
          `<script id="purple-initial-patterns" type="application/json">${initialPatternsJson}</script>`,
          { html: true },
        )
      },
    })
  }
  const metadata = routeMetadata(pathname)
  if (metadata) {
    rewriter
      .on('title', {
        element(element) {
          element.setInnerContent(metadata.title)
        },
      })
      .on('link[rel="canonical"]', {
        element(element) {
          element.setAttribute('href', metadata.url)
        },
      })
      .on('.boot-shell', {
        element(element) {
          element.setInnerContent(
            `<h1>${metadata.heading}</h1><p>${metadata.description}</p>`,
            { html: true },
          )
        },
      })
    for (const [selector, value] of [
      ['meta[name="description"]', metadata.description],
      ['meta[property="og:description"]', metadata.description],
      ['meta[property="og:title"]', metadata.title],
      ['meta[property="og:url"]', metadata.url],
      ['meta[name="twitter:description"]', metadata.description],
      ['meta[name="twitter:title"]', metadata.title],
    ] as const) {
      rewriter.on(selector, {
        element(element) {
          element.setAttribute('content', value)
        },
      })
    }
  }
  return rewriter.transform(response)
}

function routeMetadata(pathname: string): {
  title: string
  heading: string
  description: string
  url: string
} | null {
  if (pathname !== PATTERNS_PATH) return null
  return {
    title: 'Public Strudel Patterns | Purple',
    heading: 'Public Strudel patterns to play, save, and remix',
    description: PATTERNS_DESCRIPTION,
    url: `https://${CANONICAL_HOST}${PATTERNS_PATH}`,
  }
}

function serializeJsonForScript(value: SharedPatternPage): string {
  return JSON.stringify(value)
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e')
    .replaceAll('&', '\\u0026')
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029')
}

function isScriptAssetPath(value: string): boolean {
  return /^\/assets\/[A-Za-z0-9_.-]+\.js$/.test(value)
}

export function redirectToCanonicalOrigin(request: Request): Response | null {
  const url = new URL(request.url)
  if (url.hostname !== CANONICAL_HOST && url.hostname !== WWW_HOST) return null
  if (url.protocol === 'https:' && url.hostname === CANONICAL_HOST) return null

  url.protocol = 'https:'
  url.hostname = CANONICAL_HOST
  url.port = ''
  // A permanent method-preserving redirect also keeps API requests safe while
  // collapsing HTTP and www traffic to the same origin in one round trip.
  return Response.redirect(url.toString(), 308)
}

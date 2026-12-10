import {
  isShareId,
  parsePatternSort,
  parseMoodFilter,
  parseSharedPattern,
  parseSharedPatternDraft,
  PATTERN_PAGE_SIZE,
  type PatternSort,
  type SharedPattern,
  type SharedPatternDraft,
  type SharedPatternPage,
} from '@purple/core/shared-pattern'
import {
  isJsonNumber,
  isJsonString,
  jsonMembers,
  jsonText,
  type JsonValue,
} from '@purple/core/json'
import {
  base64url,
  hasContentType,
  hex,
  jsonResponse,
  readBoundedBody,
  sha256Hex,
} from './http'
import {
  type SiteverifyFetch,
  turnstileFailureResponse,
  verifyTurnstile,
} from './turnstile'

const SHARE_ACTION = 'purple_share'
const MAX_SHARE_REQUEST_BYTES = 36_000
const MAX_VOTE_REQUEST_BYTES = 128
const MAX_TURNSTILE_TOKEN_LENGTH = 2_048
const VOTER_COOKIE = 'purple_voter'
const VOTER_ID = /^[a-f0-9]{32}$/
const VOTER_MAX_AGE = 60 * 60 * 24 * 365

type PatternEnv = Pick<
  Env,
  'PATTERNS_DB' | 'SHARE_RATE_LIMITER' | 'TURNSTILE_SECRET' | 'VOTE_RATE_LIMITER'
>

interface PatternRow {
  id: string
  title: string
  code: string
  handle: string | null
  mood: string | null
  createdAt: number
  likes: number
  dislikes: number
  score: number
  viewerVote: number
}

interface VoteRow {
  likes: number
  dislikes: number
  score: number
  viewerVote: number
}

interface VoterCookie {
  id: string
  isNew: boolean
  setCookie?: string
}

export interface InitialPatternsResult {
  page: SharedPatternPage
  setCookie?: string
}

interface FreshCursor {
  sort: 'fresh'
  createdAt: number
  id: string
}

interface TopCursor {
  sort: 'top'
  score: number
  likes: number
  createdAt: number
  id: string
}

type PageCursor = FreshCursor | TopCursor

interface PageQuery {
  sql: string
  bindings: Array<number | string>
}

export async function handlePatternRequest(
  request: Request,
  env: PatternEnv,
  siteverifyFetch: SiteverifyFetch = fetch,
): Promise<Response> {
  const requestId = crypto.randomUUID()
  try {
    const url = new URL(request.url)
    if (url.pathname === '/api/shares') {
      return request.method === 'POST'
        ? createShare(request, env, siteverifyFetch, requestId)
        : methodNotAllowed('POST')
    }
    if (url.pathname === '/api/patterns') {
      return request.method === 'GET'
        ? listPatterns(request, env)
        : methodNotAllowed('GET')
    }

    const shareMatch = /^\/api\/shares\/([^/]+)$/.exec(url.pathname)
    if (shareMatch) {
      return request.method === 'GET'
        ? getPattern(request, env, shareMatch[1] ?? '')
        : methodNotAllowed('GET')
    }

    const voteMatch = /^\/api\/patterns\/([^/]+)\/vote$/.exec(url.pathname)
    if (voteMatch) {
      return request.method === 'PUT'
        ? voteOnPattern(request, env, voteMatch[1] ?? '')
        : methodNotAllowed('PUT')
    }
    return jsonResponse({ error: 'Not found.' }, 404)
  } catch (error) {
    console.error(JSON.stringify({
      event: 'pattern_api_failed',
      requestId,
      errorName: error instanceof Error ? error.name : 'NonError',
    }))
    return jsonResponse({ error: 'Pattern service is unavailable.' }, 503)
  }
}

async function createShare(
  request: Request,
  env: PatternEnv,
  siteverifyFetch: SiteverifyFetch,
  requestId: string,
): Promise<Response> {
  const url = new URL(request.url)
  const requestFailure = mutationRequestFailure(request, url)
  if (requestFailure) return requestFailure

  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown'
  const rateLimit = await env.SHARE_RATE_LIMITER.limit({ key: ip })
  if (!rateLimit.success) return rateLimited()

  const body = await readJson(request, MAX_SHARE_REQUEST_BYTES)
  const fields = jsonMembers(body)
  const draft = parseSharedPatternDraft(body)
  const turnstileToken = jsonText(fields?.get('turnstileToken')) ?? ''
  if (
    !draft ||
    turnstileToken.length < 1 ||
    turnstileToken.length > MAX_TURNSTILE_TOKEN_LENGTH
  ) {
    return jsonResponse({ error: 'Invalid shared pattern.' }, 400)
  }

  const turnstile = await verifyTurnstile(
    turnstileToken,
    SHARE_ACTION,
    url.hostname,
    request.headers.get('CF-Connecting-IP'),
    env.TURNSTILE_SECRET,
    siteverifyFetch,
    requestId,
  )
  const verificationFailure = turnstileFailureResponse(turnstile)
  if (verificationFailure) return verificationFailure

  const id = await publishSharedPattern(env, draft, requestId)
  return jsonResponse(
    { id },
    201,
    { Location: `/?s=${id}` },
  )
}

/** Insert one validated draft under a fresh short id; the caller has already
 * proven a person is behind it (Turnstile, or an agent paired to a tab). */
export async function publishSharedPattern(
  env: Pick<Env, 'PATTERNS_DB'>,
  draft: SharedPatternDraft,
  requestId: string,
): Promise<string> {
  const createdAt = Date.now()
  const id = randomShareId()
  await env.PATTERNS_DB.prepare(
    `INSERT INTO shared_patterns (id, title, code, handle, mood, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).bind(id, draft.title, draft.code, draft.handle, draft.mood, createdAt).run()
  console.log(JSON.stringify({ event: 'pattern_shared', requestId, id }))
  return id
}

async function getPattern(
  request: Request,
  env: PatternEnv,
  id: string,
): Promise<Response> {
  if (!isShareId(id)) return jsonResponse({ error: 'Pattern not found.' }, 404)
  const voter = readVoterCookie(request)
  // A freshly minted voter cookie has no votes yet, so skip hashing and the join.
  const row = voter.isNew
    ? await env.PATTERNS_DB.prepare(
        `${PATTERN_SELECT_ANONYMOUS}
         WHERE p.id = ? AND p.hidden = 0`,
      ).bind(id).first<PatternRow>()
    : await env.PATTERNS_DB.prepare(
        `${PATTERN_SELECT_WITH_VOTER}
         WHERE p.id = ? AND p.hidden = 0`,
      ).bind(await sha256Hex(voter.id), id).first<PatternRow>()
  const pattern = row && parsePatternRow(row)
  if (!pattern) return voterResponse(voter, { error: 'Pattern not found.' }, 404)
  return voterResponse(voter, { ...pattern }, 200)
}

export async function loadInitialPatternsPage(
  request: Request,
  db: D1Database,
): Promise<InitialPatternsResult> {
  const voter = readVoterCookie(request)
  const voterHash = voter.isNew ? null : await sha256Hex(voter.id)
  const page = await queryPatternPage(db, 'fresh', null, null, voterHash)
  return { page, setCookie: voter.setCookie }
}

async function listPatterns(request: Request, env: PatternEnv): Promise<Response> {
  const url = new URL(request.url)
  const sort = parsePatternSort(url.searchParams.get('sort'))
  const mood = parseMoodFilter(url.searchParams.get('mood'))
  const cursorValue = url.searchParams.get('cursor')
  const cursor = cursorValue ? decodeCursor(cursorValue, sort) : null
  if (cursorValue && !cursor) {
    return jsonResponse({ error: 'Invalid page cursor.' }, 400)
  }

  const voter = readVoterCookie(request)
  const voterHash = voter.isNew ? null : await sha256Hex(voter.id)
  const page = await queryPatternPage(env.PATTERNS_DB, sort, cursor, mood, voterHash)
  return voterResponse(voter, {
    patterns: page.patterns.map((pattern) => ({ ...pattern })),
    nextCursor: page.nextCursor,
  }, 200)
}

async function queryPatternPage(
  db: D1Database,
  sort: PatternSort,
  cursor: PageCursor | null,
  mood: string | null,
  voterHash: string | null,
): Promise<SharedPatternPage> {
  const query = pageQuery(sort, cursor, mood, voterHash)
  const result = await db.prepare(query.sql)
    .bind(...query.bindings, PATTERN_PAGE_SIZE + 1)
    .all<PatternRow>()
  const parsed: SharedPattern[] = []
  for (const row of result.results) {
    const pattern = parsePatternRow(row)
    if (!pattern) throw new Error('D1 returned an invalid shared pattern row.')
    parsed.push(pattern)
  }
  const patterns = parsed.slice(0, PATTERN_PAGE_SIZE)
  const lastPattern = patterns.at(-1)
  const nextCursor = parsed.length > PATTERN_PAGE_SIZE && lastPattern
    ? encodeCursor(sort, lastPattern)
    : null
  return { patterns, nextCursor }
}

async function voteOnPattern(
  request: Request,
  env: PatternEnv,
  id: string,
): Promise<Response> {
  const url = new URL(request.url)
  const requestFailure = mutationRequestFailure(request, url)
  if (requestFailure) return requestFailure
  if (!isShareId(id)) return jsonResponse({ error: 'Pattern not found.' }, 404)

  const voter = readVoterCookie(request)
  const [rateLimit, body, voterHash] = await Promise.all([
    env.VOTE_RATE_LIMITER.limit({ key: voteRateLimitKey(request, voter.id) }),
    readJson(request, MAX_VOTE_REQUEST_BYTES),
    sha256Hex(voter.id),
  ])
  if (!rateLimit.success) return voterResponse(voter, { error: 'Too many votes.' }, 429, {
    'Retry-After': '60',
  })

  const value = patternVote(jsonMembers(body)?.get('value'))
  if (value === null) {
    return voterResponse(voter, { error: 'Invalid vote.' }, 400)
  }

  const voteStatement = value === 0
    ? env.PATTERNS_DB.prepare(
        `DELETE FROM pattern_votes
         WHERE pattern_id = ? AND voter_hash = ?
           AND EXISTS (
             SELECT 1 FROM shared_patterns WHERE id = ? AND hidden = 0
           )`,
      ).bind(id, voterHash, id)
    : env.PATTERNS_DB.prepare(
        `INSERT INTO pattern_votes (pattern_id, voter_hash, value, updated_at)
         SELECT ?, ?, ?, ?
         WHERE EXISTS (
           SELECT 1 FROM shared_patterns WHERE id = ? AND hidden = 0
         )
         ON CONFLICT (pattern_id, voter_hash) DO UPDATE SET
           value = excluded.value,
           updated_at = excluded.updated_at`,
      ).bind(id, voterHash, value, Date.now(), id)

  const results = await env.PATTERNS_DB.batch<VoteRow>([
    voteStatement,
    env.PATTERNS_DB.prepare(
      `UPDATE shared_patterns SET (likes, dislikes, score) = (
         SELECT
           COALESCE(SUM(value = 1), 0),
           COALESCE(SUM(value = -1), 0),
           COALESCE(SUM(value), 0)
         FROM pattern_votes
         WHERE pattern_id = ?
       )
       WHERE id = ? AND hidden = 0`,
    ).bind(id, id),
    env.PATTERNS_DB.prepare(
      `SELECT p.likes, p.dislikes, p.score, COALESCE(v.value, 0) AS viewerVote
       FROM shared_patterns p
       LEFT JOIN pattern_votes v ON v.pattern_id = p.id AND v.voter_hash = ?
       WHERE p.id = ? AND p.hidden = 0`,
    ).bind(voterHash, id),
  ])
  const row = results[2]?.results[0]
  if (!row) return voterResponse(voter, { error: 'Pattern not found.' }, 404)
  const viewerVote = patternVote(row.viewerVote)
  if (
    !isNonNegativeInteger(row.likes) ||
    !isNonNegativeInteger(row.dislikes) ||
    !isSignedInteger(row.score) ||
    viewerVote === null
  ) throw new Error('D1 returned an invalid vote result.')

  return voterResponse(voter, {
    likes: row.likes,
    dislikes: row.dislikes,
    score: row.score,
    viewerVote,
  }, 200)
}

function voteRateLimitKey(request: Request, voterId: string): string {
  const connectingIp = request.headers.get('CF-Connecting-IP')?.trim()
  return connectingIp ? `ip:${connectingIp}` : `voter:${voterId}`
}

const PATTERN_COLUMNS = `p.id,
  p.title,
  p.code,
  p.handle,
  p.mood,
  p.created_at AS createdAt,
  p.likes,
  p.dislikes,
  p.score`

const PATTERN_SELECT_ANONYMOUS = `SELECT
  ${PATTERN_COLUMNS},
  0 AS viewerVote
FROM shared_patterns p`

const PATTERN_SELECT_WITH_VOTER = `SELECT
  ${PATTERN_COLUMNS},
  COALESCE(v.value, 0) AS viewerVote
FROM shared_patterns p
LEFT JOIN pattern_votes v ON v.pattern_id = p.id AND v.voter_hash = ?`

function pageQuery(
  sort: PatternSort,
  cursor: PageCursor | null,
  mood: string | null,
  voterHash: string | null,
): PageQuery {
  const selectClause = voterHash === null ? PATTERN_SELECT_ANONYMOUS : PATTERN_SELECT_WITH_VOTER
  const prefixBindings: Array<number | string> = voterHash === null ? [] : [voterHash]
  const moodClause = mood === null ? '' : 'AND p.mood = ?'
  if (mood !== null) prefixBindings.push(mood)
  if (sort === 'top') {
    const top = cursor?.sort === 'top' ? cursor : null
    const cursorClause = top
      ? `AND (
          p.score < ? OR
          (p.score = ? AND p.likes < ?) OR
          (p.score = ? AND p.likes = ? AND p.created_at < ?) OR
          (p.score = ? AND p.likes = ? AND p.created_at = ? AND p.id < ?)
        )`
      : ''
    const bindings = top
      ? [
          top.score,
          top.score, top.likes,
          top.score, top.likes, top.createdAt,
          top.score, top.likes, top.createdAt, top.id,
        ]
      : []
    return {
      sql: `${selectClause}
        WHERE p.hidden = 0 ${moodClause} ${cursorClause}
        ORDER BY p.score DESC, p.likes DESC, p.created_at DESC, p.id DESC
        LIMIT ?`,
      bindings: [...prefixBindings, ...bindings],
    }
  }

  const fresh = cursor?.sort === 'fresh' ? cursor : null
  const cursorClause = fresh
    ? 'AND (p.created_at < ? OR (p.created_at = ? AND p.id < ?))'
    : ''
  return {
    sql: `${selectClause}
      WHERE p.hidden = 0 ${moodClause} ${cursorClause}
      ORDER BY p.created_at DESC, p.id DESC
      LIMIT ?`,
    bindings: [
      ...prefixBindings,
      ...(fresh ? [fresh.createdAt, fresh.createdAt, fresh.id] : []),
    ],
  }
}

function encodeCursor(sort: PatternSort, pattern: SharedPattern): string {
  const cursor: PageCursor = sort === 'top'
    ? {
        sort,
        score: pattern.score,
        likes: pattern.likes,
        createdAt: pattern.createdAt,
        id: pattern.id,
      }
    : { sort, createdAt: pattern.createdAt, id: pattern.id }
  return btoa(JSON.stringify(cursor))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
}

function decodeCursor(value: string, sort: PatternSort): PageCursor | null {
  if (!/^[A-Za-z0-9_-]{1,400}$/.test(value)) return null
  try {
    const padded = value.replaceAll('-', '+').replaceAll('_', '/')
      .padEnd(Math.ceil(value.length / 4) * 4, '=')
    const parsed: JsonValue = JSON.parse(atob(padded))
    const fields = jsonMembers(parsed)
    const id = fields?.get('id')
    const createdAt = fields?.get('createdAt')
    if (
      jsonText(fields?.get('sort')) !== sort ||
      !isShareIdValue(id) ||
      !isNonNegativeInteger(createdAt)
    ) return null
    if (sort === 'fresh') {
      return { sort, createdAt, id }
    }
    const score = fields?.get('score')
    const likes = fields?.get('likes')
    if (!isSignedInteger(score) || !isNonNegativeInteger(likes)) return null
    return {
      sort,
      score,
      likes,
      createdAt,
      id,
    }
  } catch {
    return null
  }
}

async function readJson(request: Request, limit: number): Promise<JsonValue> {
  const body = await readBoundedBody(request, limit)
  if (!body.ok) return null
  try {
    const parsed: JsonValue = JSON.parse(body.body)
    return parsed
  } catch {
    return null
  }
}

function mutationRequestFailure(request: Request, url: URL): Response | null {
  if (request.headers.get('Origin') !== url.origin) {
    return jsonResponse({ error: 'Cross-origin submissions are not allowed.' }, 403)
  }
  return hasContentType(request, 'application/json')
    ? null
    : jsonResponse({ error: 'Unsupported request format.' }, 415)
}

function randomShareId(): string {
  return base64url(crypto.getRandomValues(new Uint8Array(9)))
}

function readVoterCookie(request: Request): VoterCookie {
  const existing = parseCookie(request.headers.get('Cookie'), VOTER_COOKIE)
  if (existing && VOTER_ID.test(existing)) {
    return { id: existing, isNew: false }
  }
  const id = randomHex(16)
  return {
    id,
    isNew: true,
    setCookie: `${VOTER_COOKIE}=${id}; Path=/; Max-Age=${VOTER_MAX_AGE}; HttpOnly; Secure; SameSite=Lax`,
  }
}

function parseCookie(header: string | null, name: string): string | null {
  for (const part of header?.split(';') ?? []) {
    const separator = part.indexOf('=')
    if (separator < 0) continue
    if (part.slice(0, separator).trim() === name) {
      return part.slice(separator + 1).trim()
    }
  }
  return null
}

function randomHex(byteLength: number): string {
  return hex(crypto.getRandomValues(new Uint8Array(byteLength)))
}

function voterResponse(
  voter: VoterCookie,
  body: JsonValue,
  status: number,
  headers: Record<string, string> = {},
): Response {
  return jsonResponse(body, status, voter.setCookie
    ? { ...headers, 'Set-Cookie': voter.setCookie }
    : headers)
}

function methodNotAllowed(allow: string): Response {
  return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: allow })
}

function rateLimited(): Response {
  return jsonResponse(
    { error: 'Too many shares from this network. Wait a minute.' },
    429,
    { 'Retry-After': '60' },
  )
}

function isShareIdValue(value: JsonValue | undefined): value is string {
  return isJsonString(value) && isShareId(value)
}

function isNonNegativeInteger(value: JsonValue | undefined): value is number {
  return isJsonNumber(value) && Number.isInteger(value) && value >= 0
}

function isSignedInteger(value: JsonValue | undefined): value is number {
  return isJsonNumber(value) && Number.isInteger(value)
}

function patternVote(value: JsonValue | undefined): -1 | 0 | 1 | null {
  return value === -1 || value === 0 || value === 1 ? value : null
}

function parsePatternRow(row: PatternRow): SharedPattern | null {
  return parseSharedPattern({
    id: row.id,
    title: row.title,
    code: row.code,
    handle: row.handle,
    mood: row.mood,
    createdAt: row.createdAt,
    likes: row.likes,
    dislikes: row.dislikes,
    score: row.score,
    viewerVote: row.viewerVote,
  })
}

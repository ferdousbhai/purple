import {
  isJsonNumber,
  isJsonString,
  jsonMembers,
  jsonText,
  type JsonValue,
} from "./json.ts";
import { MAX_PATTERN_LENGTH, MAX_TITLE_LENGTH } from "./pattern.ts";
import { isStationId } from "./stations.ts";

export { MAX_TITLE_LENGTH as MAX_SHARED_TITLE_LENGTH } from "./pattern.ts";
/** Poster names are 4chan-style: free text, no account, Anonymous by default. */
export const MAX_HANDLE_LENGTH = 24;
export const DEFAULT_HANDLE = "Anonymous";
export const PATTERN_PAGE_SIZE = 12;

export type PatternSort = "fresh" | "top";
export type PatternVote = -1 | 0 | 1;

export interface SharedPatternDraft {
  title: string;
  code: string;
  handle: string | null;
  /** The mood this pattern is filed under, or null for none. */
  station: string | null;
}

export interface SharedPattern extends SharedPatternDraft {
  id: string;
  createdAt: number;
  likes: number;
  dislikes: number;
  score: number;
  viewerVote: PatternVote;
}

export interface SharedPatternPage {
  patterns: SharedPattern[];
  nextCursor: string | null;
}

export interface PatternVoteResult {
  likes: number;
  dislikes: number;
  score: number;
  viewerVote: PatternVote;
}

const SHARE_ID = /^[A-Za-z0-9_-]{12}$/;

export function isShareId(value: string): boolean {
  return SHARE_ID.test(value);
}

export function parsePatternSort(value: string | null): PatternSort {
  return value === "top" ? "top" : "fresh";
}

export function parseSharedPatternDraft(value: JsonValue): SharedPatternDraft | null {
  const fields = jsonMembers(value);
  return fields ? parseDraftMembers(fields) : null;
}

function parseDraftMembers(
  fields: ReadonlyMap<string, JsonValue>,
): SharedPatternDraft | null {
  const title = jsonText(fields.get("title"))?.trim();
  const code = jsonText(fields.get("code"))?.trim();
  const handle = parseHandle(fields.get("handle"));
  const station = parseStation(fields.get("station"));
  if (
    !title ||
    title.length > MAX_TITLE_LENGTH ||
    title.includes("\n") ||
    !code ||
    code.length > MAX_PATTERN_LENGTH ||
    handle === undefined ||
    station === undefined
  ) return null;
  return { title, code, handle, station };
}

/** A missing or blank station is none (null); undefined marks an unknown one. */
function parseStation(value: JsonValue | undefined): string | null | undefined {
  if (value === undefined || value === null || value === "") return null;
  const station = jsonText(value);
  return station !== null && isStationId(station) ? station : undefined;
}

/** The feed's station filter: a known station id, or null for every pattern. */
export function parseStationFilter(value: string | null): string | null {
  return value !== null && isStationId(value) ? value : null;
}

/** A missing or blank handle is anonymous (null); undefined marks an unusable one. */
function parseHandle(value: JsonValue | undefined): string | null | undefined {
  if (value === undefined || value === null) return null;
  const handle = jsonText(value)?.trim();
  if (handle === undefined || handle.length > MAX_HANDLE_LENGTH || /[\n\r]/.test(handle)) {
    return undefined;
  }
  return handle || null;
}

export function parseSharedPattern(value: JsonValue): SharedPattern | null {
  const fields = jsonMembers(value);
  if (!fields) return null;
  const draft = parseDraftMembers(fields);
  const id = jsonText(fields.get("id"));
  const createdAt = nonNegativeInteger(fields.get("createdAt"));
  const vote = parseVoteMembers(fields);
  if (
    !draft ||
    !id ||
    !isShareId(id) ||
    createdAt === null ||
    !vote
  ) return null;
  return { id, ...draft, createdAt, ...vote };
}

export function parseSharedPatternPage(value: JsonValue): SharedPatternPage | null {
  const fields = jsonMembers(value);
  if (!fields) return null;
  const candidates = fields.get("patterns");
  if (!Array.isArray(candidates)) return null;
  const patterns: SharedPattern[] = [];
  for (const candidate of candidates) {
    const pattern = parseSharedPattern(candidate);
    if (!pattern) return null;
    patterns.push(pattern);
  }
  const cursor = fields.get("nextCursor");
  if (cursor !== null && !isJsonString(cursor)) return null;
  return { patterns, nextCursor: cursor };
}

export function parsePatternVoteResult(value: JsonValue): PatternVoteResult | null {
  const fields = jsonMembers(value);
  return fields ? parseVoteMembers(fields) : null;
}

function parseVoteMembers(
  fields: ReadonlyMap<string, JsonValue>,
): PatternVoteResult | null {
  const likes = nonNegativeInteger(fields.get("likes"));
  const dislikes = nonNegativeInteger(fields.get("dislikes"));
  const score = signedInteger(fields.get("score"));
  const viewerVote = patternVote(fields.get("viewerVote"));
  if (
    likes === null ||
    dislikes === null ||
    score === null ||
    viewerVote === null
  ) return null;
  return { likes, dislikes, score, viewerVote };
}

function nonNegativeInteger(value: JsonValue | undefined): number | null {
  return isJsonNumber(value) && Number.isInteger(value) && value >= 0 ? value : null;
}

function signedInteger(value: JsonValue | undefined): number | null {
  return isJsonNumber(value) && Number.isInteger(value) ? value : null;
}

function patternVote(value: JsonValue | undefined): PatternVote | null {
  return value === -1 || value === 0 || value === 1 ? value : null;
}

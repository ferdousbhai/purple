/**
 * Wire protocol between the purple-mcp bridge (an MCP server running on the
 * visitor's computer) and the studio tab. Frames are JSON text over a
 * 127.0.0.1 WebSocket; this module is the single source of truth for their
 * shapes so the Node bridge and the browser client cannot drift apart.
 *
 * The bridge is the caller: it sends requests on behalf of the visitor's
 * agent and the studio answers. The studio opens the socket (a web page
 * cannot listen) and introduces itself with a hello frame.
 */

import {
  isJsonNumber,
  isJsonString,
  parseJsonMembers,
  type JsonValue,
} from "./json.ts";
import { parseSetSections, type SetSection } from "./set.ts";

export const AGENT_LINK_PROTOCOL = 1;
/** Close code the relay uses when a newer tab claims the same pairing code.
 * The evicted tab must not race back, or two tabs evict each other forever. */
export const LINK_TAKEN_OVER_CODE = 4000;
export const AGENT_LINK_DEFAULT_PORT = 7723;

/** A request minus its correlation id; what the bridge's callers supply. */
export type AgentCall =
  | { method: "get_session" }
  | { method: "set_pattern"; code: string; title: string | null }
  | { method: "queue_set"; sections: SetSection[] }
  | { method: "play" }
  | { method: "stop" };

export type AgentRequest = AgentCall & { id: string };

export type AgentResponse =
  | { id: string; ok: true; result: JsonValue }
  | { id: string; ok: false; error: string };

/** The set, or the run of feed patterns, the tab is playing through on its own. */
export type AgentSetSnapshot = {
  kind: "set" | "feed";
  /** One-based position of the section that is playing. */
  section: number;
  sections: number;
  title: string;
  /** Null once the last section of a set is holding until more arrives. */
  secondsLeft: number | null;
};

/** The listener's focus timer, so a set can be shaped around their session. */
export type AgentTimerSnapshot = {
  phase: "focus" | "break";
  running: boolean;
  secondsLeft: number;
};

/** What the studio reports for get_session. */
export type AgentSessionSnapshot = {
  code: string;
  title: string;
  playbackState: string;
  playbackError: string | null;
  set: AgentSetSnapshot | null;
  timer: AgentTimerSnapshot | null;
};

/** What the studio reports for set_pattern. A rejected pattern is not an
 * error: the problems are feedback the agent revises against. */
export type SetPatternOutcome =
  | { committed: true }
  | { committed: false; problems: string[] };

/** What the studio reports for queue_set. One rejected section rejects the
 * whole set, so the agent never has to work out which half is playing. */
export type QueueSetOutcome =
  | { queued: true; sections: number; minutes: number }
  | { queued: false; problems: string[] };

export function encodeAgentHello(): string {
  return JSON.stringify({ type: "hello", protocol: AGENT_LINK_PROTOCOL });
}

export function decodeAgentHello(text: string): { protocol: number } | null {
  const fields = parseFrame(text, "hello");
  if (!fields) return null;
  const protocol = fields.get("protocol");
  return isJsonNumber(protocol) ? { protocol } : null;
}

export function encodeAgentRequest(request: AgentRequest): string {
  return JSON.stringify({ type: "request", ...request });
}

export function decodeAgentRequest(text: string): AgentRequest | null {
  const fields = parseFrame(text, "request");
  if (!fields) return null;
  const id = fields.get("id");
  const method = fields.get("method");
  if (!isJsonString(id) || !isJsonString(method)) return null;
  switch (method) {
    case "get_session":
    case "play":
    case "stop":
      return { id, method };
    case "set_pattern": {
      const code = fields.get("code");
      if (!isJsonString(code)) return null;
      const title = fields.get("title");
      return { id, method, code, title: isJsonString(title) ? title : null };
    }
    case "queue_set": {
      const parsed = parseSetSections(fields.get("sections"));
      return parsed.ok ? { id, method, sections: parsed.sections } : null;
    }
    default:
      return null;
  }
}

export function encodeAgentResponse(response: AgentResponse): string {
  return JSON.stringify({ type: "response", ...response });
}

export function decodeAgentResponse(text: string): AgentResponse | null {
  const fields = parseFrame(text, "response");
  if (!fields) return null;
  const id = fields.get("id");
  if (!isJsonString(id)) return null;
  const ok = fields.get("ok");
  if (ok === true) {
    const result = fields.get("result");
    return result === undefined ? null : { id, ok: true, result };
  }
  if (ok !== false) return null;
  const error = fields.get("error");
  return isJsonString(error) ? { id, ok: false, error } : null;
}

function parseFrame(
  text: string,
  type: string,
): ReadonlyMap<string, JsonValue> | null {
  const fields = parseJsonMembers(text);
  return fields?.get("type") === type ? fields : null;
}

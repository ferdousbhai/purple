/**
 * Browser client for the agent link: the tab connects out to the relay (a
 * page cannot listen), answers the agent's requests from the studio's
 * handlers, and keeps retrying quietly so the tab and the agent can arrive
 * in either order.
 */

import { useEffect, useRef, useState } from "react";
import {
  decodeAgentRequest,
  encodeAgentHello,
  encodeAgentResponse,
  LINK_TAKEN_OVER_CODE,
  type AgentCall,
  type AgentRequest,
  type AgentSessionSnapshot,
  type QueueSetOutcome,
  type SetPatternOutcome,
} from "@purple/core/agent-link";
import type { SetSection } from "@purple/core/set";
import { errorMessage } from "@purple/core/error";
import type { JsonValue } from "@purple/core/json";

type AgentPlayOutcome = { ok: true } | { ok: false; error: string };

export interface AgentLinkHandlers {
  getSession(): AgentSessionSnapshot;
  setPattern(code: string, title: string | null): Promise<SetPatternOutcome>;
  queueSet(sections: SetSection[]): Promise<QueueSetOutcome>;
  play(): Promise<AgentPlayOutcome>;
  stop(): void;
}

const FIRST_RECONNECT_DELAY_MS = 2_500;
const MAX_RECONNECT_DELAY_MS = 30_000;

/**
 * Answer one agent request: the encoded response to send back. A handler
 * failure becomes an error response; it never escapes to the socket layer.
 */
export async function answerAgentRequest(
  request: AgentRequest,
  handlers: AgentLinkHandlers,
): Promise<string> {
  try {
    const result = await dispatchAgentCall(request, handlers);
    return encodeAgentResponse({ id: request.id, ok: true, result });
  } catch (cause) {
    return encodeAgentResponse({
      id: request.id,
      ok: false,
      error: errorMessage(cause),
    });
  }
}

/** Run one call against the studio's handlers; the relay and WebMCP share it. */
export async function dispatchAgentCall(
  request: AgentCall,
  handlers: AgentLinkHandlers,
): Promise<JsonValue> {
  switch (request.method) {
    case "get_session":
      return handlers.getSession();
    case "set_pattern":
      return handlers.setPattern(request.code, request.title);
    case "queue_set":
      return handlers.queueSet(request.sections);
    case "play": {
      const outcome = await handlers.play();
      if (!outcome.ok) throw new Error(outcome.error);
      return { playing: true };
    }
    case "stop":
      handlers.stop();
      return { stopped: true };
  }
}

/** True after an agent requests this tab, until the relay disconnects. */
export function useAgentLink(options: {
  /** ws:// or wss:// endpoint: the hosted relay, or a local bridge. */
  url: string;
  handlers: AgentLinkHandlers;
}): boolean {
  const [connected, setConnected] = useState(false);
  const handlersRef = useRef(options.handlers);
  handlersRef.current = options.handlers;

  useEffect(() => {
    let socket: WebSocket | null = null;
    let reconnectTimer: number | undefined;
    let reconnectDelayMs = FIRST_RECONNECT_DELAY_MS;
    let disposed = false;
    let dormant = false;
    let takenOver = false;

    const retryLater = () => {
      reconnectTimer = window.setTimeout(connect, reconnectDelayMs);
      // Back off toward half a minute: nothing is listening for most visits,
      // and a hosted relay that is down should not be dialled 1,400 times an
      // hour by every open tab.
      reconnectDelayMs = Math.min(reconnectDelayMs * 2, MAX_RECONNECT_DELAY_MS);
    };

    const connect = () => {
      if (document.hidden) {
        // A background tab cannot be pairing with anyone; wake on focus.
        dormant = true;
        return;
      }
      dormant = false;
      const candidate = new WebSocket(options.url);
      socket = candidate;
      candidate.onopen = () => {
        candidate.send(encodeAgentHello());
        reconnectDelayMs = FIRST_RECONNECT_DELAY_MS;
      };
      candidate.onmessage = (event) => {
        // The bridge only sends text frames; anything else stringifies into
        // a frame the decoder rejects.
        const request = decodeAgentRequest(String(event.data));
        if (!request) return;
        // An open socket only means the relay answered; an agent is linked
        // once it actually asks this tab for something.
        setConnected(true);
        void answerAgentRequest(request, handlersRef.current).then((reply) => {
          if (candidate.readyState === WebSocket.OPEN) {
            candidate.send(reply);
          }
        });
      };
      candidate.onclose = (event) => {
        if (disposed) return;
        setConnected(false);
        if (event.code === LINK_TAKEN_OVER_CODE) {
          // Another tab of this browser claimed the link. Racing it back would
          // evict that tab in turn, forever; stand down permanently instead.
          // This is not `dormant`: a wake on focus must not dial the link back.
          takenOver = true;
          return;
        }
        retryLater();
      };
    };

    const wake = () => {
      if (disposed || takenOver || document.hidden || !dormant) return;
      window.clearTimeout(reconnectTimer);
      reconnectDelayMs = FIRST_RECONNECT_DELAY_MS;
      connect();
    };

    connect();
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      disposed = true;
      window.clearTimeout(reconnectTimer);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
      setConnected(false);
      socket?.close();
    };
  }, [options.url]);

  return connected;
}

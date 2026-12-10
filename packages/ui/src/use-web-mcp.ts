/**
 * WebMCP: the studio's agent tools registered on the page itself, so a
 * browser agent can compose in this tab without pairing through the relay.
 * Browsers without `modelContext` skip loading the tool catalog and Strudel
 * reference entirely.
 */

import { useEffect, useRef } from "react";
import type { AgentLinkHandlers } from "./use-agent-link";
import type { ModelContext } from "./web-mcp-register";

type ModelContextHost = { modelContext?: ModelContext };

function modelContext(): ModelContext | null {
  // SAFETY: the DOM lib does not declare modelContext yet; it is read as an
  // optional member and only used once registerTool is present.
  const host = document as ModelContextHost;
  // SAFETY: as above, for the older Chrome previews that put it on navigator.
  const legacyHost = navigator as ModelContextHost;
  const mc = host.modelContext ?? legacyHost.modelContext;
  return mc?.registerTool ? mc : null;
}

/** Register the studio tools while the studio is mounted. */
export function useWebMcpTools(handlers: AgentLinkHandlers): void {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    const mc = modelContext();
    if (!mc) return;
    const controller = new AbortController();
    void import("./web-mcp-register").then(({ registerWebMcpTools }) => {
      if (controller.signal.aborted) return;
      registerWebMcpTools(mc, () => handlersRef.current, controller.signal);
    });
    return () => controller.abort();
  }, []);
}

import {
  AGENT_TOOLS,
  formatAgentToolResult,
  planAgentToolCall,
} from "@purple/core/agent-tools";
import { jsonMembers, type JsonValue } from "@purple/core/json";
import { dispatchAgentCall, type AgentLinkHandlers } from "./use-agent-link";

// Local types for the W3C WebML CG draft; browsers without it skip the hook.
export interface ModelContextTool {
  name: string;
  title?: string;
  description: string;
  inputSchema: JsonValue;
  execute(input: JsonValue, client: { signal?: AbortSignal }): Promise<JsonValue>;
  annotations?: {
    readOnlyHint?: boolean;
    consequentialHint?: boolean;
    untrustedContentHint?: boolean;
  };
}

export interface ModelContext {
  registerTool(tool: ModelContextTool, options?: { signal?: AbortSignal }): void;
}

/** share_pattern needs the relay's per-code rate limit; the page's SHARE
 * button is the person's own Turnstile-gated path. */
const PAGE_TOOLS = AGENT_TOOLS.filter(({ name }) => name !== "share_pattern");
const READ_ONLY_TOOLS = new Set(["get_strudel_reference", "get_session"]);

/** Register every page tool until `signal` aborts. */
export function registerWebMcpTools(
  mc: ModelContext,
  getHandlers: () => AgentLinkHandlers,
  signal: AbortSignal,
): void {
  for (const tool of PAGE_TOOLS) {
    try {
      mc.registerTool(
        {
          name: tool.name,
          description: tool.description,
          inputSchema: tool.inputSchema,
          annotations: { readOnlyHint: READ_ONLY_TOOLS.has(tool.name) },
          execute: async (input) => {
            const plan = planAgentToolCall(tool.name, jsonMembers(input));
            if (plan.kind === "text") return plan.text;
            if (plan.kind !== "call") throw new Error(`Unsupported tool: ${tool.name}`);
            const result = await dispatchAgentCall(plan.call, getHandlers());
            return formatAgentToolResult(plan.call, result);
          },
        },
        { signal },
      );
    } catch {
      // A duplicate name (another mount still registered) must not break the page.
    }
  }
}

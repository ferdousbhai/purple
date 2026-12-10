/**
 * How each MCP client registers Purple and how pairing endpoints are built.
 * Kept separate from agent-tools.ts so the browser studio and /authorize page
 * do not pull the full Strudel reference into their initial bundles.
 */
export const AGENT_CLIENTS = [
  {
    id: "claude",
    label: "CLAUDE CODE",
    needsPairingCode: false,
    command: (url: string) => `claude mcp add --transport http purple ${url}`,
  },
  {
    id: "codex",
    label: "CODEX",
    needsPairingCode: false,
    command: (url: string) => `codex mcp add purple --url ${url}`,
  },
  {
    id: "other",
    label: "OTHER",
    needsPairingCode: true,
    command: (url: string) => url,
  },
] as const;

export function agentEndpoint(origin: string, pairingCode: string | null): string {
  return pairingCode === null ? `${origin}/mcp` : `${origin}/mcp/${pairingCode}`;
}

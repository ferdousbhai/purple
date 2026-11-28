import { describe, expect, it } from "vitest";
import {
  AGENT_TOOLS,
  agentGuide,
  agentGuideFull,
  connectGuide,
  formatAgentToolResult,
  planAgentToolCall,
} from "./agent-tools";
import type { AgentCall } from "./agent-link";
import type { JsonValue } from "./json";

describe("agentGuide", () => {
  it("carries every client command, tool name, and the instructions", () => {
    const guide = agentGuide("https://soundspurple.com");
    expect(guide).toContain(
      "claude mcp add --transport http purple https://soundspurple.com/mcp\n",
    );
    expect(guide).toContain("codex mcp add purple --url https://soundspurple.com/mcp\n");
    expect(guide).toContain("https://soundspurple.com/mcp/<pairing-code>");
    for (const { name } of AGENT_TOOLS) expect(guide).toContain(name);
    expect(guide).toContain("Play a set, not a loop");
  });

  it("follows the llms.txt shape and links the full guide", () => {
    const guide = agentGuide("https://soundspurple.com");
    expect(guide.startsWith("# Purple\n\n> ")).toBe(true);
    expect(guide).toContain("- [MCP endpoint](https://soundspurple.com/mcp): ");
    expect(guide).toContain("(https://soundspurple.com/llms-full.txt)");
    const full = agentGuideFull("https://soundspurple.com");
    expect(full.startsWith(guide)).toBe(true);
    expect(full).toContain("## Mini-notation");
  });
});

describe("connectGuide", () => {
  it("scopes setup to the current harness and verifies a live tab", () => {
    const origin = "https://preview.example";
    const guide = connectGuide(origin);
    expect(agentGuide(origin)).toContain(`${origin}/connect/guide`);
    expect(guide).toContain(`url = "${origin}/mcp"`);
    expect(guide).toContain(`claude mcp add --scope local --transport http purple ${origin}/mcp`);
    expect(guide).toContain("codex mcp login purple");
    expect(guide).toContain("Do not launch another agent");
    expect(guide).toContain("get_session to verify the live tab");
    expect(guide).toContain("Never approve on their behalf");
  });
});

describe("planAgentToolCall", () => {
  it("plans parameterless calls with their timeouts", () => {
    expect(planAgentToolCall("play", null)).toEqual({
      kind: "call",
      call: { method: "play" },
      timeoutMs: 120_000,
    });
  });

  it("decodes set_pattern arguments and defaults the title", () => {
    expect(
      planAgentToolCall("set_pattern", new Map([["code", 's("bd*4")']])),
    ).toEqual({
      kind: "call",
      call: { method: "set_pattern", code: 's("bd*4")', title: null },
      timeoutMs: 30_000,
    });
  });

  it("rejects set_pattern without a code string and unknown tools", () => {
    expect(() => planAgentToolCall("set_pattern", null)).toThrow(
      "requires a code string",
    );
    expect(() => planAgentToolCall("make_coffee", null)).toThrow("Unknown tool");
  });

  it("plans share_pattern as a session read followed by a publish", () => {
    expect(
      planAgentToolCall("share_pattern", new Map([["handle", "dj_anon"]])),
    ).toEqual({
      kind: "share",
      call: { method: "get_session" },
      timeoutMs: 10_000,
      title: null,
      handle: "dj_anon",
      station: null,
    });
  });

  it("plans queue_set with default minutes and names the section at fault", () => {
    const sections: JsonValue = [
      { code: 's("bd*4")', title: "Open" },
      { code: 's("hh*8")', minutes: 2 },
    ];
    expect(planAgentToolCall("queue_set", new Map([["sections", sections]]))).toEqual({
      kind: "call",
      call: {
        method: "queue_set",
        sections: [
          { code: 's("bd*4")', title: "Open", minutes: 4 },
          { code: 's("hh*8")', title: null, minutes: 2 },
        ],
      },
      timeoutMs: 150_000,
    });
    expect(() =>
      planAgentToolCall(
        "queue_set",
        new Map<string, JsonValue>([
          ["sections", [{ code: 's("bd")' }, { code: 's("hh")', minutes: 90 }]],
        ]),
      ),
    ).toThrow("Section 2 minutes");
    expect(() => planAgentToolCall("queue_set", null)).toThrow("non-empty sections");
    expect(() =>
      planAgentToolCall(
        "queue_set",
        new Map([["sections", Array.from({ length: 13 }, () => ({ code: "s()" }))]]),
      ),
    ).toThrow("at most 12 sections");
  });

  it("covers every tool in the catalog", () => {
    for (const tool of AGENT_TOOLS) {
      const args = new Map<string, JsonValue>([
        ["code", "s()"],
        ["sections", [{ code: "s()" }]],
      ]);
      expect(() => planAgentToolCall(tool.name, args)).not.toThrow();
    }
  });
});

describe("formatAgentToolResult", () => {
  it("renders the session snapshot as JSON", () => {
    const text = formatAgentToolResult(
      { method: "get_session" },
      { code: 's("bd")', playbackState: "stopped" },
    );
    expect(JSON.parse(text)).toEqual({ code: 's("bd")', playbackState: "stopped" });
  });

  it("lists rejection problems for the agent to revise against", () => {
    const text = formatAgentToolResult(
      { method: "set_pattern", code: "s()", title: null },
      { committed: false, problems: ['"bd9" does not exist'] },
    );
    expect(text).toContain("rejected the pattern");
    expect(text).toContain('- "bd9" does not exist');
  });

  it("reports a queued set, or what kept it from queueing", () => {
    const call: AgentCall = { method: "queue_set", sections: [] };
    expect(
      formatAgentToolResult(call, { queued: true, sections: 5, minutes: 20 }),
    ).toContain("Queued 5 sections, about 20 minutes");
    const rejected = formatAgentToolResult(call, {
      queued: false,
      problems: ["Section 2: It fails to evaluate: nope"],
    });
    expect(rejected).toContain("queued nothing");
    expect(rejected).toContain("- Section 2: It fails to evaluate: nope");
  });
});

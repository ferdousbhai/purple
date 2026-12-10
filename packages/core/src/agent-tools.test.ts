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

describe("agentGuide and connectGuide", () => {
  it("follow llms.txt shape with client commands, tools, instructions, and full reference", () => {
    const guide = agentGuide("https://soundspurple.com");
    expect(guide.startsWith("# Purple\n\n> ")).toBe(true);
    expect(guide).toContain(
      "claude mcp add --transport http purple https://soundspurple.com/mcp\n",
    );
    expect(guide).toContain("codex mcp add purple --url https://soundspurple.com/mcp\n");
    expect(guide).toContain("https://soundspurple.com/mcp/<pairing-code>");
    expect(guide).toContain("(https://soundspurple.com/llms-full.txt)");
    for (const { name } of AGENT_TOOLS) expect(guide).toContain(name);
    expect(guide).toContain("Play a set, not a loop");

    const full = agentGuideFull("https://soundspurple.com");
    expect(full.startsWith(guide)).toBe(true);
    expect(full).toContain("## Mini-notation");
  });

  it("scopes connectGuide to the current harness and verifies a live tab", () => {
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
  it("plans queue_set with defaults and names offending sections", () => {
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

  it("covers every tool in the catalog and rejects unknown tools", () => {
    for (const tool of AGENT_TOOLS) {
      const args = new Map<string, JsonValue>([
        ["code", "s()"],
        ["sections", [{ code: "s()" }]],
      ]);
      expect(() => planAgentToolCall(tool.name, args)).not.toThrow();
    }
    expect(() => planAgentToolCall("make_coffee", null)).toThrow("Unknown tool");
  });
});

describe("formatAgentToolResult", () => {
  it("formats pattern and queue_set rejections and confirmations", () => {
    const rejectedPattern = formatAgentToolResult(
      { method: "set_pattern", code: "s()", title: null },
      { committed: false, problems: ['"bd9" does not exist'] },
    );
    expect(rejectedPattern).toContain("rejected the pattern");
    expect(rejectedPattern).toContain('- "bd9" does not exist');

    const call: AgentCall = { method: "queue_set", sections: [] };
    expect(
      formatAgentToolResult(call, { queued: true, sections: 5, minutes: 20 }),
    ).toContain("Queued 5 sections, about 20 minutes");
    const rejectedSet = formatAgentToolResult(call, {
      queued: false,
      problems: ["Section 2: It fails to evaluate: nope"],
    });
    expect(rejectedSet).toContain("queued nothing");
    expect(rejectedSet).toContain("- Section 2: It fails to evaluate: nope");
  });
});

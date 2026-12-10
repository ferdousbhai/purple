# purple-mcp

An MCP stdio server that lets a local agent play music in a Purple tab over
127.0.0.1.

Most people should use the hosted MCP relay at `https://soundspurple.com/mcp`
(see [README.md](../../README.md#connecting-your-agent)). This bridge is the
offline alternative for local development or keeping pattern code off the
network.

## Setup

Requires Node 22.18 or newer (the bin runs the TypeScript sources directly).

After running `pnpm install` in a checkout, register the bridge with your agent:

```sh
claude mcp add purple -- node <repo>/packages/agent-bridge/bin/purple-mcp.mjs
codex mcp add purple -- node <repo>/packages/agent-bridge/bin/purple-mcp.mjs
```

Open Purple, set `"local": true` inside the `purple-agent-link` `localStorage`
entry (no UI toggles this), and reload the tab. Both the bridge and the tab use
port 7723.

## Tools

The tool surface is shared with the hosted relay via `@purple/core/agent-tools`:

- `get_strudel_reference`: the notation reference patterns must stay within
  (works before a tab connects)
- `get_session`: editor code, title, playback state, active set, and focus timer
- `set_pattern`: replace the editor pattern; the studio validates against its
  sound registry and returns problems to revise against
- `queue_set`: hand the tab a whole set of sections to play unattended, in
  order, crossfading between them
- `play`: play the editor pattern, crossfading if music is already playing
- `stop`: stop playback
- `share_pattern`: publish the editor pattern to the public feed; works only
  through the hosted relay, so the bridge returns an error

The server also ships MCP `instructions` describing how a Purple set runs:
hand the tab a whole set with `queue_set` so the music keeps moving after the
agent's turn ends.

Browsers only allow sound after a click, so the first `play` or `queue_set`
after a page load may ask the visitor to press `PLAY` in the tab once.

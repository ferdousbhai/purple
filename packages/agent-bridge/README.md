# purple-mcp

An MCP stdio server that lets a local agent (Claude Code, or any MCP client)
play music in a Purple tab entirely over 127.0.0.1.

Most people do not need it: the website hosts an MCP relay at
https://soundspurple.com/mcp. Claude Code and Codex register that endpoint and
approve the pairing once in the browser; other clients use the private pairing
address the studio's agent panel shows. This bridge is the fully offline
alternative for development or for keeping even pattern code off the wire.

## Setup

Requires Node 22.18 or newer (the bin runs the TypeScript sources directly).

From a checkout, register the bridge with your agent:

```sh
claude mcp add purple -- node <repo>/packages/agent-bridge/bin/purple-mcp.mjs
codex mcp add purple -- node <repo>/packages/agent-bridge/bin/purple-mcp.mjs
```

Then open Purple and point the tab at the bridge by setting `"local": true`
inside the `purple-agent-link` localStorage entry
(no UI toggles this). Ask the agent to make music. The bridge and the tab both
use port 7723.

## Tools

The tool surface is shared with the hosted relay via `@purple/core/agent-tools`:

- `get_strudel_reference`: the notation reference patterns must stay within
  (works before a tab connects)
- `get_session`: editor code, title, and playback state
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

Browsers only allow sound after a click, so the first `play` after a page
load may ask the visitor to press PLAY in the tab once.

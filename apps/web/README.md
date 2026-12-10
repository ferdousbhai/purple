# Purple Web

The Vite-built React SPA and Cloudflare Worker for Purple.

```text
browser <- MCP relay <- visitor's own agent      pattern code and session state
   |
   +-> localStorage                              pairing code, saved patterns, session state
   +-> Strudel Web Audio                         playback
   +-> Purple Worker                             OAuth, agent guides, feedback, sharing
          |
          +-> Email                              submitted feedback fields
          +-> D1                                 shared patterns and votes
```

The Worker serves static assets, the Durable Object MCP relay, stateless signed
OAuth, agent guides, Turnstile-protected feedback email, and the D1-backed
public pattern API. Patterns reach D1 only on an explicit share (the `SHARE`
button behind Turnstile or a paired agent's `share_pattern` tool), alongside
anonymous votes.

See [README.md](../../README.md#architecture) for routes and
[AGENTS.md](../../AGENTS.md) for module boundaries.

From the repository root:

```bash
pnpm run dev
pnpm run check          # also builds
pnpm run deploy         # migrates remote D1, then deploys that build
```

# Purple

Local-first browser studio where the visitor's own MCP agent writes and plays Strudel music.

## Code index

- `apps/web/src/components/purple-studio.tsx` and `apps/web/src/components/agent-card.tsx`: studio composition and the agent pairing panel
- `apps/web/src/lib/agent-link-storage.ts`: the tab's pairing code and relay endpoints
- `apps/web/src/lib/media-channel.ts` and `apps/web/src/lib/playback.ts`: browser audio ownership and activation
- `apps/web/src/lib/patterns.ts` and `apps/web/src/lib/public-patterns.ts`: private library and explicit public sharing
- `apps/web/worker/index.ts`, `apps/web/worker/http.ts`, `apps/web/worker/feedback.ts`, and `apps/web/worker/patterns.ts`: Worker routing, feedback, public patterns, and votes
- `apps/web/vite/superdough-worklet.ts`: same-origin AudioWorklet emission
- `packages/core/src/`: dependency-free Strudel reference, starter patterns, parsing, validation, and transitions
- `packages/core/src/agent-clients.ts`, `packages/core/src/agent-link.ts`, `packages/core/src/agent-tools.ts`, and `packages/core/src/mcp-server.ts`: client registration commands, agent wire protocol, the shared MCP tool surface and JSON-RPC server, and the instructions that teach a continuous set; `agentGuide`, `agentGuideFull`, and `connectGuide` generate `/llms.txt`, `/llms-full.txt`, and `/connect/guide` (served by the Worker, listed in `runWorkerFirst`)
- `apps/web/worker/agent-relay.ts`: hosted MCP endpoint and the Durable Object pairing an agent with its tab
- `apps/web/worker/oauth.ts` and `apps/web/src/components/agent-authorize.tsx`: MCP authorization with the browser as the authenticator, and the Allow page
- `packages/agent-bridge/src/`: purple-mcp, the optional fully offline stdio bridge
- `packages/ui/src/use-agent-link.ts`: browser WebSocket client answering agent requests
- `packages/ui/src/use-web-mcp.ts` and `packages/ui/src/web-mcp-register.ts`: WebMCP, the same tools (minus `share_pattern`) lazy-loaded when `document.modelContext` is present and run through the same handlers
- `packages/ui/src/safe-strudel.ts` and `packages/ui/src/strudel-runtime.ts`: allowlisted Strudel interpreter and direct Strudel runtime composition without `@strudel/transpiler`
- `packages/ui/src/use-playback.ts`: playback, crossfades, and derived transport state
- `packages/core/src/set.ts` and `packages/ui/src/use-section-queue.ts`: the `queue_set` wire shape and the queue that plays a set, or the public feed, through unattended
- `packages/core/src/moods.ts`, `packages/core/src/seed-patterns.ts`, and `scripts/seed-patterns.mjs`: the mood list, the seeded gallery, and the generator for the seed migration
- `packages/core/src/focus-timer.ts`, `packages/ui/src/use-focus-timer.ts`, and `packages/ui/src/use-ambient-layers.ts`: the focus timer and the synthesized background layers
- `apps/web/src/lib/session.ts` and `apps/web/src/components/session-bar.tsx`: the state that outlives a route change and the strip that shows it
- `packages/ui/src/session-store.ts`: working-pattern persistence
- `apps/web/migrations/` and `apps/web/cloudflare.config.ts`: public-pattern schema and Worker bindings

## Boundaries

- Purple runs no inference. The agent is the composer; the studio validates, plays, and stores. A browser-minted pairing code is the only way a remote agent reaches a tab (a browser agent already on the page uses the WebMCP tools instead): it travels either inside a token the person's own browser approved on `/authorize`, or pasted as `/mcp/<code>`. The Worker keeps no accounts and no token tables; every OAuth artifact is a signed payload. The relay (or the offline purple-mcp bridge) carries nothing but session state and pattern code.
- The personal library and the working pattern stay in the browser. Only a share publishes a title, code, handle, and mood to D1: the SHARE button behind Turnstile, or the agent's `share_pattern` tool through the hosted relay, rate-limited per pairing code.
- A set keeps evolving because `AGENT_INSTRUCTIONS` says so: both MCP front ends advertise them on initialize. The tab's queue only plays code that already exists, in order and by the clock: a set its agent handed over with `queue_set`, or the shared patterns of the feed view the listener pressed play on. It never writes or alters a pattern, and anything else that takes the transport ends it.
- A share may carry one mood from `packages/core/src/moods.ts`. Mood ids are stored in D1 under a CHECK constraint written in the `0003` migration (the column was called `station` until `0006` renamed it), so add to the list with a new migration and never rename one. Seed ids derive from titles, so never retitle one; any change to the seeds ships as a new migration written by `scripts/seed-patterns.mjs`.
- Keep browser composition in `apps/web`, dependency-free product logic in `packages/core`, and React, editor, Strudel, playback, and persistence modules in `packages/ui`.
- Browser audio activation and iOS behavior belong in `apps/web/src/lib/media-channel.ts`; safe evaluation belongs in `packages/ui/src/safe-strudel.ts`.

## Commands

```sh
pnpm run check
```

Do not deploy unless explicitly requested; the deploy script applies remote D1 migrations.

## Cloudflare CLI

Use the `cf` CLI alone for Cloudflare work in this repository: deploys, builds and
their logs, secrets, D1, R2, Tunnels and network routes. No Wrangler, as a command,
a config file or a dependency. Find commands with
`cf cli search "<what you want to do>"`, then check `<command> --help`.

# Contributing

## Quick start

Purple requires Node.js 22.18+ and the pnpm version pinned in `package.json`.

```bash
pnpm install
pnpm run dev
```

Run `pnpm run check` before opening a pull request. It runs linting, tests,
TypeScript typechecking, and the production build.

## Layout

See [README.md](README.md#architecture) for the workspace overview and
[AGENTS.md](AGENTS.md) for the code index and system boundaries.

- Keep `packages/core` free of runtime dependencies because it ships in the
  browser bundle.
- Put shared studio logic in `packages/core` or `packages/ui`, and browser
  composition in `apps/web`.
- Custom `oxlint` rules live in `tools/oxlint`; repository checks and the seed
  migration generator live in `scripts/`.

import { fileURLToPath } from 'node:url'
import { cloudflare } from '@cloudflare/vite-plugin'
import { defineConfig } from 'vite'
import viteReact from '@vitejs/plugin-react'
import { sameOriginSuperdoughWorklet } from './vite/superdough-worklet.ts'
import { initialBundleBudget } from './vite/initial-bundle-budget.ts'
import { hostedPageHints } from './vite/hosted-page-hints.ts'

// The hosted CI build enforces the synchronous startup graph, excluding lazy
// editor and audio-engine chunks. Keep headroom for small product changes.
const INITIAL_JAVASCRIPT_GZIP_BUDGET = 80 * 1024

export default defineConfig({
  server: { port: 3000 },
  resolve: {
    alias: {
      // @strudel/core imports SalatRepl from @kabelsalat/web only for
      // compileKabel(), which Purple's safe expression language never exposes.
      '@kabelsalat/web': fileURLToPath(
        new URL('../../packages/ui/src/kabelsalat-stub.ts', import.meta.url),
      ),
    },
  },
  build: {
    // The hosted document embeds the one application stylesheet. Keeping CSS
    // out of lazy-chunk metadata prevents Vite from requesting that deleted
    // asset again when a route or editor chunk is evaluated.
    cssCodeSplit: false,
    // CodeMirror is deliberately deferred. Initial JavaScript has the stricter
    // gzip gate above; retain a warning for other chunks.
    chunkSizeWarningLimit: 525,
  },
  plugins: [
    viteReact(),
    // The Cloudflare plugin adds a Worker build environment. The worklet
    // rewrite and the bundle checks concern only the browser bundle.
    ...[
      sameOriginSuperdoughWorklet(),
      initialBundleBudget(INITIAL_JAVASCRIPT_GZIP_BUDGET),
      hostedPageHints(),
    ].map((plugin) => ({ ...plugin, applyToEnvironment: clientOnly })),
    cloudflare(),
  ],
})

function clientOnly(environment: { name: string }): boolean {
  return environment.name === 'client'
}

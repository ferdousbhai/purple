import { describe, expect, it } from 'vitest'
import { measureInitialJavaScript, type BundleChunkInput } from './initial-bundle-budget'

function chunk(
  fileName: string,
  options: Partial<BundleChunkInput> = {},
): BundleChunkInput {
  return {
    code: 'export{}',
    fileName,
    imports: [],
    isEntry: false,
    modules: {},
    ...options,
  }
}

describe('measureInitialJavaScript', () => {
  it('walks static entry imports once and excludes lazy chunks', () => {
    const report = measureInitialJavaScript([
      chunk('entry.js', {
        code: 'import"./vendor.js"',
        imports: ['vendor.js'],
        isEntry: true,
        modules: { '/project/src/main.tsx': { renderedLength: 50 } },
      }),
      chunk('vendor.js', {
        code: 'import"./shared.js"',
        imports: ['shared.js'],
        modules: { '/project/node_modules/react/index.js': { renderedLength: 500 } },
      }),
      chunk('shared.js', {
        code: 'export const s=1',
      }),
      chunk('editor.js', {
        code: 'export const editor=1',
        modules: { '/project/node_modules/editor/index.js': { renderedLength: 5_000 } },
      }),
    ])

    expect(report.initialFiles).toEqual(['entry.js', 'shared.js', 'vendor.js'])
    expect(report.minifiedBytes).toBe(54)
    expect(report.gzipBytes).toBeGreaterThan(0)
    expect(report.largestModules[0]).toMatchObject({ renderedBytes: 500 })
  })
})

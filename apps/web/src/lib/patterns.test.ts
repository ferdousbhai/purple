import { afterEach, describe, expect, it, vi } from 'vitest'
import { parseStored, sharedLibraryId, uniquePatternTitle } from './patterns'
import { localStorageStub } from '@purple/ui/testing'

const pattern = {
  id: 'a',
  title: 'Late night',
  code: 's("bd sd")',
  createdAt: 1,
  updatedAt: 2,
}

describe('parseStored', () => {
  it('reads current arrays and legacy TanStack DB object maps', () => {
    expect(parseStored(JSON.stringify([pattern]))).toEqual([pattern])
    const legacy = { '"a"': { versionKey: 'uuid-1', data: pattern } }
    expect(parseStored(JSON.stringify(legacy))).toEqual([pattern])
  })

  it('strips unknown fields and drops malformed, out-of-bounds, or corrupt data', () => {
    const stored = [
      { ...pattern, internal: 'discard me' },
      { ...pattern, id: 'b', title: '' },
      { ...pattern, code: 'x'.repeat(30_001) },
      { ...pattern, updatedAt: 'yesterday' },
    ]
    expect(parseStored(JSON.stringify(stored))).toEqual([pattern])
    expect(parseStored('not json')).toEqual([])
    expect(parseStored('null')).toEqual([])
  })

  it('keeps a valid public share reference and rejects a malformed one', () => {
    const shared = { ...pattern, shareId: 'Abc_123-xYz9' }
    expect(parseStored(JSON.stringify([shared]))).toEqual([shared])
    expect(parseStored(JSON.stringify([{ ...pattern, shareId: 'short' }]))).toEqual([])
    expect(sharedLibraryId(shared.shareId)).toBe('shared:Abc_123-xYz9')
  })
})

describe('uniquePatternTitle', () => {
  it('numbers colliding copies while staying within the 60-character limit', () => {
    expect(uniquePatternTitle('Late night', [])).toBe('Late night')
    expect(
      uniquePatternTitle('Late night', [
        { title: 'Late night' },
        { title: 'Late night (2)' },
      ]),
    ).toBe('Late night (3)')
    const longTitle = 'x'.repeat(60)
    const copy = uniquePatternTitle(longTitle, [{ title: longTitle }])
    expect(copy).toHaveLength(60)
    expect(copy.endsWith(' (2)')).toBe(true)
  })
})

describe('pattern persistence', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  it('reports durable saves and rejects writes when storage throws', async () => {
    const { values, window } = localStorageStub()
    vi.stubGlobal('window', window)
    const { upsertPattern } = await import('./patterns')
    expect(upsertPattern(pattern)).toBe(true)
    expect([...values.values()].some((raw) => raw.includes('Late night'))).toBe(true)

    vi.resetModules()
    vi.stubGlobal('window', {
      localStorage: {
        getItem: () => null,
        setItem: () => {
          throw new DOMException('blocked', 'QuotaExceededError')
        },
        removeItem: () => undefined,
      },
    })
    const blocked = await import('./patterns')
    expect(blocked.upsertPattern(pattern)).toBe(false)
  })
})

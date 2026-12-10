import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSharedPattern } from './public-patterns'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('createSharedPattern', () => {
  const draft = { title: 'Acid rain', code: 's("bd*4")', handle: null, mood: null }

  it('maps HTTP failure statuses to visitor-facing publish errors', async () => {
    for (const [status, expected] of [
      [429, 'Too many shares from this network. Wait a minute.'],
      [404, 'Pattern service is not running in this dev server.'],
      [403, 'Bot protection expired or failed. Please retry.'],
    ] as const) {
      vi.stubGlobal('fetch', async () => new Response(null, { status }))
      await expect(createSharedPattern(draft, 'token')).rejects.toThrow(expected)
    }
    vi.stubGlobal(
      'fetch',
      async () => Response.json({ error: 'Pattern service is unavailable.' }, { status: 503 }),
    )
    await expect(createSharedPattern(draft, 'token')).rejects.toThrow(
      'Pattern service is unavailable.',
    )
  })

  it('surfaces a reachability error when the network itself fails', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('Failed to fetch')
    })
    await expect(createSharedPattern(draft, 'token'))
      .rejects.toThrow('Purple could not reach the public pattern service.')
  })
})

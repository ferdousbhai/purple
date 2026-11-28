import { readFile } from 'node:fs/promises'
import { SEED_PATTERNS } from '@purple/core/seed-patterns'
import { STATIONS } from '@purple/core/stations'
import { describe, expect, it } from 'vitest'
// @ts-expect-error The seed script is plain JavaScript with no declarations.
import { seedSql } from '../../../scripts/seed-patterns.mjs'

describe('station seeds', () => {
  it('ships the migration the seed script writes', async () => {
    const migration = await readFile(
      new URL('../migrations/0004_seed_stations.sql', import.meta.url),
      'utf8',
    )
    expect(migration).toBe(seedSql())
  })

  it('gives every station enough patterns to play for a while', () => {
    for (const { id } of STATIONS) {
      const tracks = SEED_PATTERNS.filter(({ station }) => station === id)
      expect(tracks.length, id).toBeGreaterThanOrEqual(4)
    }
  })

  it('keeps the migration constraint in step with the station list', async () => {
    const schema = await readFile(
      new URL('../migrations/0003_pattern_stations.sql', import.meta.url),
      'utf8',
    )
    const listed = STATIONS.map(({ id }) => `'${id}'`).join(', ')
    expect(schema).toContain(`station IN (${listed})`)
  })
})

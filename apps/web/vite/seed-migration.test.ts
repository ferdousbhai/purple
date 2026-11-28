import { readFile } from 'node:fs/promises'
import { RETIRED_SEED_TITLES, SEED_PATTERNS } from '@purple/core/seed-patterns'
import { MOODS } from '@purple/core/moods'
import { describe, expect, it } from 'vitest'
// @ts-expect-error The seed script is plain JavaScript with no declarations.
import { seedSql } from '../../../scripts/seed-patterns.mjs'

describe('mood seeds', () => {
  it('ships the seeds as they stand in its newest seed migration', async () => {
    const migration = await readFile(
      new URL('../migrations/0008_seed_review.sql', import.meta.url),
      'utf8',
    )
    expect(migration).toBe(seedSql())
  })

  it('never seeds a title it has retired', () => {
    const seeded = new Set(SEED_PATTERNS.map(({ title }) => title))
    for (const title of RETIRED_SEED_TITLES) expect(seeded.has(title), title).toBe(false)
  })

  it('gives every mood something to play', () => {
    for (const { id } of MOODS) {
      const tracks = SEED_PATTERNS.filter(({ mood }) => mood === id)
      expect(tracks.length, id).toBeGreaterThanOrEqual(1)
    }
  })

  it('keeps the migration constraint in step with the mood list', async () => {
    // The column was named station when its CHECK was written; 0006 renamed
    // the column and SQLite carried the list of allowed ids across.
    const schema = await readFile(
      new URL('../migrations/0003_pattern_stations.sql', import.meta.url),
      'utf8',
    )
    const listed = MOODS.map(({ id }) => `'${id}'`).join(', ')
    expect(schema).toContain(`station IN (${listed})`)
  })
})

// Writes the migration that loads SEED_PATTERNS into shared_patterns:
//   node scripts/seed-patterns.mjs > apps/web/migrations/0004_seed_stations.sql
// Ids derive from titles, so a row that is already there keeps its code,
// votes and date and only takes its station. A test holds the migration to
// this output; a later change to the seeds goes in a new migration.
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { SEED_PATTERNS } from "../packages/core/src/seed-patterns.ts";

const MINUTE_MS = 60_000;
/** Fixed so the migration is the same bytes on every run: 2026-11-28 UTC. */
const SEEDED_AT = Date.UTC(2026, 10, 28);

function shareId(title) {
  return createHash("sha256").update(title).digest("base64url").slice(0, 12);
}

function sql(value) {
  if (value === null) return "NULL";
  return Number.isFinite(value) ? String(value) : `'${String(value).replaceAll("'", "''")}'`;
}

export function seedSql() {
  const rows = SEED_PATTERNS.map(({ title, code, station }, index) => {
    // Array order is gallery order under FRESH: the first entry is the newest.
    const createdAt = SEEDED_AT - index * MINUTE_MS;
    return `(${[shareId(title), title, code, "Purple", station, createdAt].map(sql).join(", ")})`;
  });
  return (
    "INSERT INTO shared_patterns (id, title, code, handle, station, created_at) VALUES\n" +
    `${rows.join(",\n")}\n` +
    "ON CONFLICT (id) DO UPDATE SET station = excluded.station;\n"
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.stdout.write(seedSql());
}

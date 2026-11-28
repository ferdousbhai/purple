// Writes the migration that loads SEED_PATTERNS into shared_patterns:
//   node scripts/seed-patterns.mjs > apps/web/migrations/<next>_seed_<what>.sql
// Ids derive from titles, so a row that is already there keeps its votes and
// date and takes the seed's code and mood, and a retired seed's row is deleted
// along with its votes. A test holds the newest seed
// migration to this output; applied migrations are history and stay as they
// are, so a change to the seeds always goes out as a new one.
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { RETIRED_SEED_TITLES, SEED_PATTERNS } from "../packages/core/src/seed-patterns.ts";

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
  const rows = SEED_PATTERNS.map(({ title, code, mood }, index) => {
    // Array order is gallery order under FRESH: the first entry is the newest.
    const createdAt = SEEDED_AT - index * MINUTE_MS;
    return `(${[shareId(title), title, code, "Purple", mood, createdAt].map(sql).join(", ")})`;
  });
  const retired = RETIRED_SEED_TITLES.map((title) => sql(shareId(title))).join(", ");
  return (
    "INSERT INTO shared_patterns (id, title, code, handle, mood, created_at) VALUES\n" +
    `${rows.join(",\n")}\n` +
    "ON CONFLICT (id) DO UPDATE SET code = excluded.code, mood = excluded.mood;\n" +
    (retired ? `\nDELETE FROM shared_patterns WHERE handle = 'Purple' AND id IN (${retired});\n` : "")
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.stdout.write(seedSql());
}

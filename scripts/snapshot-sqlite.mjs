// Make a consistent copy, including committed WAL data. Publish only a
// verified file and never overwrite an existing backup or database.
import assert from "node:assert/strict"
import { linkSync, mkdtempSync, rmSync } from "node:fs"
import { dirname, join } from "node:path"
import { backup, DatabaseSync } from "node:sqlite"

const [source, destination] = process.argv.slice(2)
assert.ok(
  source && destination && process.argv.length === 4,
  "Usage: node scripts/snapshot-sqlite.mjs SOURCE NEW_FILE"
)
process.umask(0o077)
const temp = mkdtempSync(join(dirname(destination), ".def9-snapshot-"))
try {
  const copy = join(temp, "snapshot.sqlite")
  const db = new DatabaseSync(source, { readOnly: true })
  try {
    await backup(db, copy)
  } finally {
    db.close()
  }
  const snapshot = new DatabaseSync(copy, { readOnly: true })
  try {
    assert.equal(
      snapshot.prepare("PRAGMA integrity_check").get().integrity_check,
      "ok"
    )
    assert.equal(snapshot.prepare("PRAGMA foreign_key_check").get(), undefined)
  } finally {
    snapshot.close()
  }
  linkSync(copy, destination)
} finally {
  rmSync(temp, { recursive: true, force: true })
}

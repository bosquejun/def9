import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { DatabaseSync } from "node:sqlite"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

const script = fileURLToPath(new URL("./snapshot-sqlite.mjs", import.meta.url))

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "def9-snapshot-test-"))
  const source = join(dir, "live.sqlite")
  const target = join(dir, "backup.sqlite")
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  function copy() {
    const result = spawnSync(process.execPath, [script, source, target], {
      encoding: "utf8",
      timeout: 15000,
    })
    if (result.error) throw result.error
    assert.equal(result.signal, null)
    assert.equal(
      readdirSync(dir).some((name) => name.startsWith(".def9-snapshot-")),
      false
    )
    return result
  }
  return { source, target, copy }
}

test("live backup includes committed WAL rows and excludes unfinished writes", (t) => {
  const { source, target, copy } = fixture(t)
  const db = new DatabaseSync(source)
  try {
    db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA wal_autocheckpoint = 0;
      CREATE TABLE feedbacks (id TEXT PRIMARY KEY);
      INSERT INTO feedbacks VALUES ('committed');
      BEGIN IMMEDIATE;
      INSERT INTO feedbacks VALUES ('pending');
    `)
    assert.ok(existsSync(source + "-wal"))
    const result = copy()
    assert.equal(result.status, 0, result.stderr)
    db.exec("COMMIT")
    const saved = new DatabaseSync(target, { readOnly: true })
    try {
      assert.deepEqual(
        saved.prepare("SELECT id FROM feedbacks").all().map((row) => row.id),
        ["committed"]
      )
    } finally {
      saved.close()
    }
  } finally {
    db.close()
  }
})

test("a repeated destination preserves the previous file byte for byte", (t) => {
  const { source, target, copy } = fixture(t)
  const db = new DatabaseSync(source)
  db.exec("CREATE TABLE feedbacks (id TEXT PRIMARY KEY)")
  db.close()
  writeFileSync(target, "previous snapshot")
  const result = copy()
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /EEXIST/)
  assert.equal(readFileSync(target, "utf8"), "previous snapshot")
})

test("an invalid foreign key prevents publication", (t) => {
  const { source, target, copy } = fixture(t)
  const db = new DatabaseSync(source)
  db.exec(`
    PRAGMA foreign_keys = OFF;
    CREATE TABLE organizations (id INTEGER PRIMARY KEY);
    CREATE TABLE members (org INTEGER REFERENCES organizations(id));
    INSERT INTO members VALUES (42);
  `)
  db.close()
  const result = copy()
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /members/)
  assert.equal(existsSync(target), false)
})

test("missing or corrupt sources never create a backup", (t) => {
  const { source, target, copy } = fixture(t)
  assert.notEqual(copy().status, 0)
  assert.equal(existsSync(source), false)
  assert.equal(existsSync(target), false)
  writeFileSync(source, "invalid SQLite content")
  assert.notEqual(copy().status, 0)
  assert.equal(existsSync(target), false)
})

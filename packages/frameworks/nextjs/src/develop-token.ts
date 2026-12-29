import { randomBytes } from "node:crypto"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"

function readToken(file: string) {
  try {
    const token = readFileSync(file, "utf8").trim()
    return token.length >= 32 ? token : undefined
  } catch {
    return undefined
  }
}

/**
 * The setup token to use in `next dev`, which starts Def9 again after an edit
 * and when it first compiles the API. Every start would make a new token, and
 * the one in the terminal would stop working. The file is where tools keep
 * their caches, so Git ignores it and a restart of `next dev` finds it.
 */
export function readDevelopToken(root = process.cwd()) {
  const file = join(
    /* turbopackIgnore: true */ root,
    "node_modules/.cache/def9/setup-token"
  )
  const saved = readToken(file)
  if (saved) return saved
  const token = randomBytes(32).toString("base64url")
  try {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, token, { mode: 0o600 })
  } catch {
    // Without the file, the app starts with a new token each time.
  }
  return token
}

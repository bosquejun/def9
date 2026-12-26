import assert from "node:assert/strict"
import { test } from "node:test"

import { countDownloads } from "../scripts/directory/index.ts"

test("a package without a count from npm goes without one", async (context) => {
  const warn = context.mock.method(console, "warn", () => {})
  const answers: Record<string, () => Response> = {
    "@acme/files": () => Response.json({ downloads: 1186 }),
    "def9-unused": () => Response.json({ downloads: 0 }),
    "def9-new": () => Response.json({ error: "not found" }, { status: 404 }),
    "def9-busy": () => new Response("Too many requests", { status: 429 }),
    "def9-odd": () => Response.json({ downloads: "many" }),
    "def9-offline": () => {
      throw new TypeError("fetch failed")
    },
  }
  const asked: string[] = []
  const counts = await countDownloads(Object.keys(answers), async (address) => {
    const [, name] = /\/last-month\/(.*)/.exec(String(address))!
    asked.push(name!)
    return answers[name!]!()
  })
  assert.deepEqual(asked, Object.keys(answers))
  assert.deepEqual(counts, { "@acme/files": 1186 })
  // Being new isn't a fault, so only the last three are worth a warning.
  assert.equal(warn.mock.callCount(), 3)
})

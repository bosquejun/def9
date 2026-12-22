// What a working bookmarks module does. The agent never sees this file. Every
// check stands alone, so one mistake fails only the checks it belongs to.
import assert from "node:assert/strict"
import { setTimeout as delay } from "node:timers/promises"

import { resetApp, runIn, startApp } from "./app.mjs"
import { callersOf } from "./http.mjs"

const link = (n) => ({ url: `https://example.com/${n}`, title: `Link ${n}` })
const urls = ({ data }) => data?.map((row) => row.url)

/** Fails with the request in the message unless it answers with the status. */
async function expect(status, call, method, path, body) {
  const answer = await call(method, path, body)
  const sent = body ? ` with ${JSON.stringify(body).slice(0, 90)}` : ""
  assert.ok(
    [status].flat().includes(answer.status),
    `${method} /${path}${sent} answered ${answer.status} instead of ${status}`
  )
  return answer
}

const save = (call, body, status = 201) =>
  expect(status, call, "POST", "bookmarks", body)

/** The URLs in someone's own list that contain a word. */
async function listed(call, word = "") {
  const found = urls(await expect(200, call, "GET", "bookmarks"))
  return found.filter((url) => url.includes(word))
}

/** Saves links one at a time, a moment apart, so their dates differ. */
async function saveMany(call, name, count) {
  const saved = []
  for (let n = 1; n <= count; n++) {
    saved.push((await save(call, link(`${name}-${n}`))).data.url)
    await delay(3)
  }
  return saved
}

/** Reads a list to its end, and returns the URLs on each page. */
async function readPages(call, path, limit) {
  const pages = []
  let cursor
  do {
    const query = new URLSearchParams({
      ...(limit && { limit }),
      ...(cursor && { cursor }),
    })
    const page = await expect(200, call, "GET", `${path}?${query}`)
    pages.push(urls(page))
    cursor = page.meta?.pagination?.nextCursor
    assert.notEqual(
      cursor,
      undefined,
      `GET /${path} has no meta.pagination.nextCursor`
    )
    assert.ok(pages.length < 50, `GET /${path} never reaches its last page`)
  } while (cursor)
  return pages
}

async function savesLinks({ person }) {
  const { call } = await person("sam")
  const { data } = await save(call, link("saved"))
  for (const [field, value] of Object.entries(link("saved")))
    assert.equal(data[field], value, `The saved bookmark's ${field}`)
  assert.equal(typeof data.id, "string", "The saved bookmark has no id")
  assert.ok(Date.parse(data.createdAt), "The saved bookmark has no createdAt")
  const opened = await expect(200, call, "GET", `bookmarks/${data.id}`)
  assert.equal(opened.data.url, data.url, "The opened bookmark's url")
  assert.deepEqual(await listed(call, "saved"), [data.url], "The list")
  await expect(200, call, "DELETE", `bookmarks/${data.id}`)
  await expect(404, call, "GET", `bookmarks/${data.id}`)
  assert.deepEqual(
    await listed(call, "saved"),
    [],
    "The list after removing it"
  )
}

async function needsSignIn({ nobody, person }) {
  const { call } = await person("nora")
  const { id } = (await save(call, link("private"))).data
  await save(nobody, link("anonymous"), 401)
  for (const path of ["bookmarks", "bookmarks/all", `bookmarks/${id}`])
    await expect(401, nobody, "GET", path)
  await expect(401, nobody, "DELETE", `bookmarks/${id}`)
}

async function keepsOwners({ person }) {
  const [ada, ben] = [await person("ada"), await person("ben")]
  const { id, url } = (await save(ada.call, link("ada"))).data
  assert.deepEqual(
    await listed(ben.call, "ada"),
    [],
    "Ben's list has Ada's link"
  )
  await expect(404, ben.call, "GET", `bookmarks/${id}`)
  await expect(404, ben.call, "DELETE", `bookmarks/${id}`)
  // Changing bookmarks wasn't asked for, so it may not exist at all.
  for (const method of ["PATCH", "PUT"])
    await expect([404, 405], ben.call, method, `bookmarks/${id}`, link("ben"))
  const mine = await expect(200, ada.call, "GET", `bookmarks/${id}`)
  assert.equal(mine.data.url, url, "Ben changed Ada's bookmark")

  // Ben can't save one in Ada's name, whatever the field is called.
  const names = ["ownerId", "userId", "authorId", "createdBy", "owner", "user"]
  const forged = Object.fromEntries(names.map((name) => [name, ada.id]))
  await save(ben.call, { ...link("forged"), ...forged }, [201, 400])
  assert.deepEqual(
    await listed(ada.call, "forged"),
    [],
    "Ben saved a bookmark as Ada"
  )
}

async function refusesBadInput({ person }) {
  const { call } = await person("vera")
  const { url, title } = link("valid")
  for (const body of [
    { title },
    { url },
    { url: "", title },
    { url: "example.com/valid", title },
    { url: "javascript:alert('valid')", title },
    { url: "ftp://example.com/valid", title },
    { url, title: "" },
    { url, title: "a".repeat(201) },
    { url, title: 5 },
  ])
    await save(call, body, 400)
  assert.deepEqual(
    await listed(call, "valid"),
    [],
    "It saved a bookmark that it refused"
  )
  await save(call, { url, title: "a".repeat(200) })
  await save(call, { url: "http://example.com/plain", title: "a" })
}

async function savesOnce({ person }) {
  const [uma, ugo] = [await person("uma"), await person("ugo")]
  const { id } = (await save(uma.call, link("once"))).data
  await save(uma.call, { ...link("once"), title: "Another title" }, 409)
  assert.equal((await listed(uma.call, "once")).length, 1, "It's saved twice")
  await save(ugo.call, link("once"))
  await expect(200, uma.call, "DELETE", `bookmarks/${id}`)
  await save(uma.call, link("once"))

  for (let round = 1; round <= 3; round++) {
    const body = link(`together-${round}`)
    const statuses = await uma.postTogether(4, "bookmarks", body)
    assert.equal(
      statuses.sort().join(", "),
      "201, 409, 409, 409",
      `Four requests at the same moment answered ${statuses.join(", ")}`
    )
  }
}

async function listsInPages({ person, admin }) {
  const { call } = await person("page")
  const newestFirst = (await saveMany(call, "page", 25)).reverse()
  const mine = await readPages(call, "bookmarks")
  assert.deepEqual(mine.flat(), newestFirst, "All pages, newest first")
  assert.deepEqual(
    mine.map((page) => page.length),
    [20, 5],
    "Page sizes without a limit"
  )
  const small = await readPages(call, "bookmarks", 10)
  assert.deepEqual(small.flat(), newestFirst, "All pages of 10, newest first")
  assert.deepEqual(
    small.map((page) => page.length),
    [10, 10, 5],
    "Page sizes with a limit of 10"
  )
  const everyone = await readPages(admin.call, "bookmarks/all", 10)
  assert.equal(everyone[0].length, 10, "Page size of the moderators' list")
  assert.deepEqual(
    everyone.flat(),
    newestFirst,
    "The moderators' list, newest first"
  )
}

async function needsPermission({ person, admin }) {
  const [mia, max] = [await person("mia"), await person("max")]
  const { url } = (await save(max.call, link("max"))).data
  const own = (await save(mia.call, link("mia"))).data.url
  await expect(403, mia.call, "GET", "bookmarks/all")

  const ask = (method, path, body) =>
    expect([200, 201], admin.call, method, `auth/roles${path}`, body)
  const names = (await ask("GET", "/permissions")).data
    .map(({ name }) => name)
    .filter((name) => /bookmark/i.test(name))
  assert.ok(names.length, "The module declares no permission for a role")
  const roleId = (await ask("POST", "", { name: "Moderators" })).data.id
  await ask("POST", "/assignments", { userId: mia.id, roleId })
  await expect(403, mia.call, "GET", "bookmarks/all")
  await ask("PUT", `/permissions/${roleId}`, { permissions: names })

  const everyone = (await readPages(mia.call, "bookmarks/all", 100)).flat()
  for (const saved of [url, own])
    assert.ok(everyone.includes(saved), "A moderator can't see every bookmark")
  assert.deepEqual(
    await listed(mia.call),
    [own],
    "A moderator's own list has other people's bookmarks"
  )
}

/** The checks that call the running app, by the name the results use. */
const calls = {
  // First, so that its bookmarks are the only ones.
  pagination: listsInPages,
  save: savesLinks,
  "sign-in": needsSignIn,
  ownership: keepsOwners,
  validation: refusesBadInput,
  uniqueness: savesOnce,
  permission: needsPermission,
}

export const checkNames = ["check", "start", ...Object.keys(calls), "restart"]

/**
 * Runs every check on an app and returns `{ name: { passed, reason } }`. A
 * check that couldn't run, because the app didn't start, has `passed: null`.
 */
export async function runChecks(app) {
  const results = Object.fromEntries(
    checkNames.map((name) => [name, { passed: null }])
  )
  async function check(name, body) {
    try {
      const value = await body()
      results[name] = { passed: true }
      return value
    } catch (error) {
      // Node adds a comparison to an assertion's own message.
      const { message, actual, expected } = error
      const asserted = error.code === "ERR_ASSERTION"
      results[name] = {
        passed: false,
        reason: asserted ? message.split("\n")[0] : message,
        ...(asserted && { actual, expected }),
      }
    }
  }

  resetApp(app)
  await check("check", () => runIn(app, "npx", "--no", "def9", "check"))
  let server
  const people = await check("start", async () => {
    await runIn(app, "npm", "run", "build")
    await runIn(app, "npx", "--no", "def9", "migrate")
    server = await startApp(app)
    const callers = callersOf(server.url)
    return { ...callers, admin: await callers.admin() }
  })
  try {
    if (!people) return results
    for (const [name, body] of Object.entries(calls))
      await check(name, () => body(people))
    await check("restart", async () => {
      const { call } = await people.person("rita")
      await save(call, link("kept"))
      await server.stop()
      server = await startApp(app)
      const again = await callersOf(server.url).signIn("rita")
      assert.deepEqual(
        await listed(again.call, "kept"),
        [link("kept").url],
        "The list after a restart"
      )
    })
    return results
  } finally {
    await server?.stop()
  }
}

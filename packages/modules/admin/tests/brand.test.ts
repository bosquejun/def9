import assert from "node:assert/strict"
import { mkdtemp, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test, type TestContext } from "node:test"

import admin from "@def9/admin"
import { defineAdmin, initials, TenantAvatar } from "@def9/admin-kit"
import type { TenantBrand } from "@def9/admin-kit/host"
import { QueryClient, QueryObserver } from "@tanstack/react-query"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"

import { createAccess } from "../dist/app/access/access.js"
import { createBrandQuery, lastBrand } from "../dist/app/brand/query.js"
import { writeSource } from "../dist/server/source.js"
import { contract } from "./support/notes.ts"

type FindBrand = NonNullable<
  NonNullable<Parameters<typeof createBrandQuery>[0]["tenants"]>["brand"]
>

const acme = { name: "Acme", logo: null }

/** What a browser tab remembers until it's closed. */
function rememberInTab(t: TestContext) {
  const before = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage")
  const kept = new Map<string, string>()
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
    },
  })
  t.after(() => {
    if (before) Object.defineProperty(globalThis, "sessionStorage", before)
    else Reflect.deleteProperty(globalThis, "sessionStorage")
  })
}

function brandQuery(brand: FindBrand | undefined, queryClient: QueryClient) {
  return createBrandQuery({
    tenants: { id: "organizations", brand },
    tenant: "acme",
    api: "client",
    queryClient,
  })
}

test("a page asks the module that provides tenants whose it is", async (t) => {
  rememberInTab(t)
  const queryClient = new QueryClient()
  const asked: Parameters<FindBrand>[0][] = []
  const query = brandQuery(async (context) => {
    asked.push(context)
    return { ...acme, slug: "acme" } as TenantBrand
  }, queryClient)
  assert.deepEqual(await queryClient.fetchQuery(query), acme)
  assert.deepEqual(asked, [
    { id: "organizations", api: "client", queryClient, tenant: "acme" },
  ])
  // Someone who comes back from Google opens a page that names no tenant.
  assert.deepEqual(lastBrand(), acme)
})

test("a brand nobody can find leaves the app's own, and later the one it had", async (t) => {
  rememberInTab(t)
  const queryClient = new QueryClient()
  let answer: () => Promise<TenantBrand | null> = async () => {
    throw new Error("No organization has this web address.")
  }
  const query = brandQuery(() => answer(), queryClient)
  const ask = () => queryClient.fetchQuery({ ...query, staleTime: 0 })
  assert.equal(await ask(), null)
  assert.equal(lastBrand(), null)
  assert.equal(await brandQuery(undefined, queryClient).queryFn(), null)

  answer = async () => acme
  assert.deepEqual(await ask(), acme)
  // The connection dropped just after someone saved a new name.
  answer = () => Promise.reject(new TypeError("Failed to fetch"))
  assert.deepEqual(await ask(), acme)
  // Not a brand, so nothing of it may end up in the page.
  answer = async () => ({ name: "", logo: null })
  assert.deepEqual(await ask(), acme)
})

test("nobody waits long for a brand before they can sign in", async (t) => {
  rememberInTab(t)
  t.mock.timers.enable({ apis: ["setTimeout"] })
  const query = brandQuery(() => new Promise(() => {}), new QueryClient())
  const found = query.queryFn()
  t.mock.timers.tick(5000)
  assert.equal(await found, null)
})

/** The admin's own cache, for someone who may open it. */
const accessFor = (userId: string) =>
  createAccess({
    app: {
      queryOptions: () => ({
        queryFn: async () => ({ userId, permissions: [] }),
        retry: () => false,
      }),
    },
    tenant: undefined,
    tenants: true,
  })

test(
  "a brand that couldn't be found is asked for again after sign-in",
  {
    timeout: 5000,
  },
  async (t) => {
    rememberInTab(t)
    const { queryClient, refresh } = accessFor("one")
    let signedIn = false
    const query = brandQuery(async () => {
      if (!signedIn) throw new Error("This app hides brands from strangers.")
      return acme
    }, queryClient)
    const shown: (TenantBrand | null | undefined)[] = []
    const found = new Promise<void>((resolve) => {
      // Shows each answer, as a page does.
      const page = new QueryObserver(queryClient, query)
      const close = page.subscribe(({ data }) => {
        if (data !== shown.at(-1)) shown.push(data)
        if (data) resolve()
      })
      t.after(close)
    })
    await queryClient.fetchQuery(query)
    signedIn = true
    await refresh()
    await found
    // The app's own brand stays until then, and no loader takes its place.
    assert.deepEqual(shown, [null, acme])
  }
)

test("a brand stays when someone signs in or out, unlike their data", async (t) => {
  rememberInTab(t)
  const access = accessFor("one")
  const { queryClient } = access
  const query = brandQuery(async () => acme, queryClient)
  await queryClient.fetchQuery(query)
  queryClient.setQueryData(["organizations", "listMembers"], ["one"])
  await access.refresh()
  assert.deepEqual(queryClient.getQueryData(query.queryKey), acme)
  assert.equal(
    queryClient.getQueryData(["organizations", "listMembers"]),
    undefined
  )
})

test("the first page shows no logo when it could be a tenant's", async (t) => {
  const workDir = await mkdtemp(join(tmpdir(), "def9-source-"))
  t.after(() => rm(workDir, { recursive: true, force: true }))
  const { options } = admin() as {
    options: Parameters<typeof writeSource>[0]["options"]
  }
  const firstPage = async (tenants: boolean) => {
    await writeSource({
      options,
      entries: [],
      tenants,
      appRoot: workDir,
      workDir,
    })
    return readFile(join(workDir, "index.html"), "utf8")
  }
  assert.match(await firstPage(false), /<html lang="en" class="dark">/)
  assert.match(
    await firstPage(true),
    /<html lang="en" class="dark def9-no-logo">/
  )
})

test("a tenant without a logo gets its initials, in whole characters", () => {
  for (const [name, expected] of [
    ["Acme Corp", "AC"],
    ["Northside Press and Workshop", "NW"],
    ["acme", "A"],
    ["ops team@example.test", "O"],
    // Half of an emoji can't be shown, or put in an address.
    ["🌱 Greenhouse", "🌱G"],
    ["  ", ""],
  ]) {
    assert.equal(initials(name), expected, name)
  }
  const avatar = renderToStaticMarkup(
    createElement(TenantAvatar, { name: "Acme Corp", logo: null })
  )
  // Its name is always beside it, so a screen reader skips the letters.
  assert.match(avatar, /aria-hidden="true"[^>]*>AC</)
})

test("a module says how to find a brand with a function", () => {
  const Page = async () => ({ default: () => null })
  const define = (brand: unknown) =>
    defineAdmin(contract, {
      tenants: { switcher: Page, start: Page, brand: brand as FindBrand },
    }).tenants?.brand
  const find = async () => acme
  assert.equal(define(find), find)
  assert.equal(define(undefined), undefined)
  assert.throws(() => define("Acme"), /Expected a function/)
})

// The same options in two UI frameworks, so nothing in them assumes React.
import assert from "node:assert/strict"
import { test } from "node:test"

import { createQueryOptions } from "@def9/client/query"
import * as react from "@tanstack/react-query"
import * as vue from "@tanstack/vue-query"
import { createElement } from "react"
import { renderToString as renderReact } from "react-dom/server"
import { computed, createSSRApp, h, onServerPrefetch, ref } from "vue"
import { renderToString as renderVue } from "vue/server-renderer"

import { startLibrary } from "./support/app.ts"

async function startShelf(t: Parameters<typeof startLibrary>[0]) {
  const { api } = await startLibrary(t)
  const { id } = (await api.library.books.create({ title: "Dune" })).data
  return { id, books: createQueryOptions(api).library.books }
}

test("React Query renders the options", async (t) => {
  const { id, books } = await startShelf(t)
  const client = new react.QueryClient()
  await client.prefetchQuery(books.get.queryOptions({ id }))
  await client.prefetchInfiniteQuery(books.list.infiniteQueryOptions())

  function Shelf() {
    const book = react.useQuery(books.get.queryOptions({ id }))
    const sure = react.useSuspenseQuery(books.get.queryOptions({ id }))
    const list = react.useInfiniteQuery(books.list.infiniteQueryOptions())
    const create = react.useMutation(books.create.mutationOptions())
    const title: string | undefined = book.data?.title
    const pages: number = sure.data.pages
    const code: string | undefined = book.error?.code
    const total = list.data?.pages.flatMap((page) => page.data).length
    // Type-checks the call without making it.
    const add = () => create.mutate({ title: "Emma" })
    return createElement(
      "p",
      { onClick: add },
      `${title} ${pages} ${total} ${code}`
    )
  }
  const html = renderReact(
    createElement(react.QueryClientProvider, { client }, createElement(Shelf))
  )
  assert.equal(html, "<p>Dune 1 1 undefined</p>")
})

test("Vue Query renders the same options, and follows reactive input", async (t) => {
  const { id, books } = await startShelf(t)
  const app = createSSRApp({
    setup() {
      const chosen = ref("missing")
      const book = vue.useQuery(
        computed(() => books.get.queryOptions({ id: chosen.value }))
      )
      const list = vue.useInfiniteQuery(books.list.infiniteQueryOptions())
      const create = vue.useMutation(books.create.mutationOptions())
      onServerPrefetch(async () => {
        await book.suspense()
        const code: string | undefined = book.error.value?.code
        assert.equal(code, "NOT_FOUND")
        chosen.value = id
        await Promise.all([book.suspense(), list.suspense()])
      })
      return () => {
        const title: string | undefined = book.data.value?.title
        const total = list.data.value?.pages.flatMap((page) => page.data).length
        const onClick = () => create.mutate({ title: "Emma" })
        return h("p", { onClick }, `${title} ${total}`)
      }
    },
  })
  app.use(vue.VueQueryPlugin)
  assert.equal(await renderVue(app), "<p>Dune 1</p>")
})

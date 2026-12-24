import assert from "node:assert/strict"
import { test } from "node:test"

import { AdminPage, AdminPageSkeleton, PageTabs } from "@def9/admin-kit"
import { createElement as h } from "react"
import { renderToStaticMarkup } from "react-dom/server"

test("a page is one centered column by default", () => {
  const html = renderToStaticMarkup(
    h(AdminPage, {
      title: "Feedback",
      description: "Most votes first.",
      children: "rows",
    })
  )
  assert.match(html, /<h1[^>]*>Feedback<\/h1>/)
  assert.match(html, /data-width="default"/)
  assert.doesNotMatch(html, /<aside/)
})

test("a page fills the workspace only when it asks to", () => {
  const html = renderToStaticMarkup(
    h(AdminPage, {
      title: "Feedback",
      width: "full",
      children: "rows",
    })
  )
  assert.match(html, /data-width="full"/)
  assert.doesNotMatch(html, /max-w-5xl/)
})

test("a narrow page keeps to a reading width", () => {
  const html = renderToStaticMarkup(
    h(AdminPage, { title: "Password", width: "narrow", children: "form" })
  )
  assert.match(
    html,
    /data-width="narrow"[^>]*max-w-3xl|max-w-3xl[^>]*data-width="narrow"/
  )
})

test("an aside makes a second column after the main one", () => {
  const html = renderToStaticMarkup(
    h(AdminPage, { title: "Request", aside: "properties", children: "main" })
  )
  assert.ok(html.indexOf("main") < html.indexOf("<aside"))
  assert.match(html, /<aside[^>]*>properties<\/aside>/)
})

test("page tabs open the first tab unless told otherwise", () => {
  const tabs = [
    { value: "general", label: "General", content: "general panel" },
    { value: "voting", label: "Voting", content: "voting panel" },
  ]
  const first = renderToStaticMarkup(h(PageTabs, { label: "Settings", tabs }))
  assert.match(first, /aria-label="Settings"/)
  assert.match(first, /general panel/)
  assert.doesNotMatch(first, /voting panel/)

  const chosen = renderToStaticMarkup(
    h(PageTabs, { label: "Settings", tabs, defaultValue: "voting" })
  )
  assert.match(chosen, /voting panel/)
  assert.doesNotMatch(chosen, /general panel/)
})

test("a page's skeleton keeps its layout and says once that it's loading", () => {
  const html = renderToStaticMarkup(
    h(AdminPageSkeleton, {
      title: "Members",
      label: "Loading members…",
      width: "full",
      actions: "action shapes",
      aside: "aside shapes",
      children: "main shapes",
    })
  )
  assert.match(html, /data-width="full"/)
  assert.match(html, /<h1[^>]*>Members<\/h1>/)
  assert.equal(html.match(/role="status"/g)?.length, 1)
  assert.match(html, /role="status"[^>]*><span[^>]*>Loading members…/)
  for (const shapes of ["action", "main", "aside"]) {
    assert.match(
      html,
      new RegExp(`<div aria-hidden="true" inert=""[^>]*>${shapes} shapes`)
    )
  }
})

test("a skeleton has no heading while the record's name is unknown", () => {
  const html = renderToStaticMarkup(
    h(AdminPageSkeleton, { children: "shapes" })
  )
  assert.doesNotMatch(html, /<h1/)
  assert.match(html, /<header.*data-slot="skeleton".*<\/header>/)
})

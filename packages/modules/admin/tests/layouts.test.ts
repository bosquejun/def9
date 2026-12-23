import assert from "node:assert/strict"
import { test } from "node:test"

import { AdminPage, PageTabs } from "@def9/admin-kit"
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

import assert from "node:assert/strict"
import { test } from "node:test"

import { defineEntity, resource } from "@def9/core"
import { createElement as h } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { z } from "zod"

import {
  optionValue,
  resourceInput,
  writable,
} from "../../../admin-kit/dist/resource-fields.js"
import { ResourceForm } from "../../../admin-kit/dist/resource-form.js"

const { create, update } = resource(
  defineEntity({
    schema: {
      title: z.string(),
      level: z.enum(["beginner", "advanced"]).default("beginner"),
      size: z.enum(["small", "large"]),
      mood: z.enum(["", "calm"]).nullable(),
      priority: z.enum({ Low: 1, High: 2 }).nullable().default(null),
      code: z.enum({ Number: 1, Text: "1" }),
    },
  })
).operations

/** What the form posts for the given choices, where null chooses nothing. */
function formOf(choices: Record<string, unknown>) {
  const form = new FormData()
  for (const [name, value] of Object.entries(choices))
    form.set(name, optionValue(value))
  form.set("title", "Note")
  return form
}

/** Each select in the form, with its posted value and the text it shows. */
function selects(input: z.ZodType, row?: Record<string, unknown>) {
  const html = renderToStaticMarkup(
    h(ResourceForm, {
      schema: input,
      row: row && { id: "1", ...row },
      save: async () => {},
      cancel: () => {},
    })
  )
  assert.doesNotMatch(html, /<select/)
  return Object.fromEntries(
    html
      .split("<label")
      .slice(1)
      .filter((field) => field.includes('data-slot="select-trigger"'))
      .map((field) => {
        const input = field.match(/<input[^>]*>/)![0]
        const attribute = (name: string) =>
          input.match(new RegExp(` ${name}="([^"]*)"`))?.[1] ?? ""
        return [
          attribute("name"),
          [
            attribute("value").replaceAll("&quot;", '"'),
            field.match(/data-slot="select-value"[^>]*>([^<]*)</)![1],
          ],
        ]
      })
  )
}

test("enum fields can be written, and types without a control can't", () => {
  assert.equal(writable(create.input), true)
  assert.equal(writable(update.input), true)
  for (const field of [
    z.object({ city: z.string() }),
    z.array(z.enum(["a", "b"])),
    z.date(),
    z.union([z.string(), z.number()]),
  ])
    assert.equal(writable(z.object({ title: z.string(), field })), false)
})

test("creating leaves defaults to the schema and keeps each option's type", () => {
  const untouched = { level: null, mood: null, priority: null }
  assert.deepEqual(
    resourceInput(
      create.input,
      formOf({ ...untouched, size: "small", code: "1" })
    ),
    { title: "Note", size: "small", mood: null, code: "1" }
  )
  const chosen = {
    level: "advanced",
    size: "large",
    mood: "",
    priority: 2,
    code: 1,
  }
  const input = resourceInput(create.input, formOf(chosen))
  assert.deepEqual(input, { title: "Note", ...chosen })
  assert.deepEqual(create.input.parse(input), input)
})

test("a required enum with nothing chosen fails on its own field", () => {
  const input = resourceInput(create.input, formOf({ size: null, code: 1 }))
  assert.equal("size" in input, false)
  const { error } = create.input.safeParse({ ...input, mood: null })
  assert.deepEqual(
    error?.issues.map(({ path }) => path),
    [["size"]]
  )
})

test("editing sends only the enums that changed", () => {
  const row = {
    id: "1",
    title: "Note",
    level: "beginner",
    size: "small",
    mood: "",
    priority: 1,
    code: 1,
  }
  assert.deepEqual(resourceInput(update.input, formOf(row), row), { id: "1" })
  const changed = { level: "advanced", mood: null, priority: 2, code: "1" }
  const input = resourceInput(update.input, formOf({ ...row, ...changed }), row)
  assert.deepEqual(input, { id: "1", ...changed })
  assert.deepEqual(update.input.parse(input), input)
})

test("a new record's selects start on the default, unset or nothing", () => {
  assert.deepEqual(selects(create.input), {
    level: ["", "Use default"],
    size: ["", "Choose an option"],
    mood: ["", "Unset"],
    priority: ["", "Use default"],
    code: ["", "Choose an option"],
  })
})

test("a record's selects start on its values", () => {
  const row = {
    title: "Note",
    level: "advanced",
    size: "large",
    mood: "",
    priority: null,
    code: "1",
  }
  assert.deepEqual(selects(update.input, row), {
    level: ['"advanced"', "advanced"],
    size: ['"large"', "large"],
    mood: ['""', "—"],
    priority: ["", "Unset"],
    code: ['"1"', "1"],
  })
})

test("yes and no fields use the same select", () => {
  const input = z.object({
    visible: z.boolean(),
    pinned: z.boolean().nullable(),
    open: z.boolean().default(true),
  })
  assert.deepEqual(selects(input), {
    visible: ["false", "No"],
    pinned: ["", "Unset"],
    open: ["", "Use default"],
  })
  assert.deepEqual(selects(input, { visible: true, pinned: false }), {
    visible: ["true", "Yes"],
    pinned: ["false", "No"],
    open: ["false", "No"],
  })
})

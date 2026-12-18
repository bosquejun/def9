import assert from "node:assert/strict"
import { test } from "node:test"

import { Def9Error, formErrors } from "@def9/client"

import { failure, startLibrary } from "./support/app.ts"

test("bad input goes to its fields, and other failures to the form", async (t) => {
  const { api } = await startLibrary(t)
  const { books, lend } = api.library
  // @ts-expect-error The contract wants a string and a number.
  const invalid = await failure(books.create({ title: 1, pages: "many" }))
  const { form, fields } = formErrors(invalid)
  assert.equal(form, undefined)
  assert.deepEqual(Object.keys(fields), ["title", "pages"])

  assert.deepEqual(formErrors(await failure(lend({ id: "taken" }))), {
    form: "The book is on loan",
    fields: {},
  })
})

test("nested fields are named as TanStack Form names them", () => {
  const invalid = (...paths: (string | number)[][]) =>
    new Def9Error({
      code: "VALIDATION_FAILED",
      kind: "bad_request",
      message: "Invalid input",
      operation: "library.echo",
      details: {
        issues: paths.map((path, index) => ({
          code: "custom",
          path,
          message: `issue ${index}`,
        })),
      },
    })
  assert.deepEqual(
    formErrors(invalid(["tags", 0, "name"], ["a", "b"], ["a", "b"])),
    { fields: { "tags[0].name": "issue 0", "a.b": "issue 1" } }
  )
  // An issue without a field concerns the whole input.
  assert.deepEqual(formErrors(invalid([])), {
    form: "Invalid input",
    fields: {},
  })
  const bug = new TypeError("a bug")
  assert.throws(
    () => formErrors(bug),
    (error) => error === bug
  )
})

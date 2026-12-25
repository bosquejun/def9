import assert from "node:assert/strict"
import { test } from "node:test"

import {
  filtersIn,
  matches,
  noFilters,
  queryOf,
  type Filters,
} from "../src/lib/directory-filters.ts"

const cards = [
  {
    type: "Module",
    category: "Identity",
    text: "Auth Module Identity Passwords, roles and API keys. npx def9 add auth",
  },
  {
    type: "Module",
    category: "Payments",
    text: "Billing Module Payments Paid through Stripe. npx def9 add billing",
  },
  {
    type: "Extension",
    category: "Payments",
    text: "Plan limits Extension Payments Stops invites. npx def9 add plan-limits",
  },
]

/** The names of the cards that are left. */
const left = (filters: Partial<Filters>) =>
  cards
    .filter((card) => matches(card, { ...noFilters, ...filters }))
    .map(({ text }) => /^[A-Z][a-z]+/.exec(text)?.[0])

test("every card is left until someone searches or filters", () => {
  assert.deepEqual(left({}), ["Auth", "Billing", "Plan"])
  assert.deepEqual(left({ search: "  " }), ["Auth", "Billing", "Plan"])
})

test("a search finds cards with all of its words, in any order", () => {
  assert.deepEqual(left({ search: "stripe" }), ["Billing"])
  assert.deepEqual(left({ search: "STRIPE paid" }), ["Billing"])
  assert.deepEqual(left({ search: "stripe passwords" }), [])
  // The start of a word is enough, since the list changes while people type.
  assert.deepEqual(left({ search: "pass" }), ["Auth"])
  // As people write the same thing, or paste it from npm.
  for (const search of ["api keys", "api-keys", "API key"])
    assert.deepEqual(left({ search }), ["Auth"], search)
  assert.deepEqual(left({ search: "@def9/plan-limits" }), ["Plan"])
})

test("the type, the category and the search narrow the list together", () => {
  assert.deepEqual(left({ type: "Module" }), ["Auth", "Billing"])
  assert.deepEqual(left({ category: "Payments" }), ["Billing", "Plan"])
  assert.deepEqual(left({ type: "Extension", category: "Payments" }), ["Plan"])
  assert.deepEqual(left({ type: "Extension", search: "stripe" }), [])
})

test("the address keeps the filters", () => {
  const filters = {
    search: "api keys & more",
    type: "Extension",
    category: "Payments",
  }
  const query = queryOf(filters)
  assert.equal(
    query,
    "?search=api+keys+%26+more&type=extension&category=payments"
  )
  assert.deepEqual(filtersIn(query, cards), filters)

  assert.equal(queryOf(noFilters), "")
  assert.equal(queryOf({ search: " " }), "")
  assert.equal(queryOf({ search: "stripe " }), "?search=stripe")
})

test("an address can't filter by something that no card has", () => {
  const none = { search: "", type: undefined, category: undefined }
  assert.deepEqual(filtersIn("", cards), none)
  assert.deepEqual(filtersIn("?type=theme&category=", cards), none)
  assert.deepEqual(filtersIn("?category=PAYMENTS", cards), {
    ...none,
    category: "Payments",
  })
})

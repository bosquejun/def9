import type { Route } from "./reference.ts"

type Schema = Record<string, unknown>

/** Values that break handlers that trust their input. */
const hostileValues: unknown[] = [
  null,
  true,
  0,
  -1,
  1.5,
  1e308,
  Number.MAX_SAFE_INTEGER + 1,
  "",
  " ",
  "a".repeat(100_000),
  "nul\u0000byte",
  "\ud800 unpaired surrogate",
  "🙂".repeat(60),
  "'; DROP TABLE auth__users; --",
  "%00",
  "__proto__",
  "2026-02-30T25:00:00Z",
  [],
  [null],
  [[[]]],
  Array<string>(2000).fill("x"),
  {},
  { toString: null, length: -1 },
]

/** Whole bodies that aren't the JSON object every route expects. */
const hostileBodies = [
  "",
  " ",
  "{",
  "null",
  "true",
  "0",
  '"text"',
  "[]",
  "[{}]",
  "{}{}",
  "﻿{}",
  "{'a':1}",
  "NaN",
  '{"a":1e999}',
  '{"__proto__":{"admin":true}}',
  '{"constructor":{"prototype":{"admin":true}}}',
  `${"[".repeat(20_000)}${"]".repeat(20_000)}`,
  `${'{"a":'.repeat(20_000)}1${"}".repeat(20_000)}`,
]

const contentTypes = [
  "text/plain",
  "application/x-www-form-urlencoded",
  "multipart/form-data; boundary=x",
  "application/xml",
  "application/json; charset=utf-16",
  "not a content type",
]

const hostileIds = [
  "missing",
  "%00",
  "%20",
  "%2F",
  "%2e%2e%2f",
  "%F0%9F%99%82",
  "__proto__",
  "constructor",
  "-1",
  "a".repeat(90),
  "a".repeat(3000),
]

const base64 = (value: unknown) =>
  Buffer.from(JSON.stringify(value)).toString("base64url")

const hostileQueryValues = [
  "",
  " ",
  "-1",
  "0",
  "1.5",
  "1e999",
  "101",
  "99999999999999999999",
  "NaN",
  "\u0000",
  "🙂",
  "a".repeat(5000),
  // Cursors that decode to the wrong shape or type.
  ...[null, {}, [], [1], [null, "x"], ["x", "y"], [1, "y"], ["", ""]].map(
    base64
  ),
  base64([{ a: 1 }, "x"]),
  base64(["\u0000", "\u0000"]),
  base64(["x", "y", "z"]),
]

let emails = 0

/** A value the schema accepts, so each test changes one thing at a time. */
function validValue(schema: Schema): unknown {
  if ("const" in schema) return schema.const
  if (Array.isArray(schema.enum)) return schema.enum[0]
  if (schema.format === "email") return `person${emails++}@example.test`
  switch (Array.isArray(schema.type) ? schema.type[0] : schema.type) {
    case "integer":
    case "number":
      return 1
    case "array":
      return []
    case "object":
      return validObject(schema)
    default:
      return "a valid text value"
  }
}

function validObject(schema: Schema) {
  const fields = Object.entries((schema.properties ?? {}) as Schema)
  return Object.fromEntries(
    fields.map(([name, field]) => [name, validValue(field as Schema)])
  )
}

export type Attempt = {
  path: string
  raw?: string
  body?: unknown
  headers?: Record<string, string>
}

/**
 * Requests that each get one thing wrong. `ids` are real records for the item
 * routes, so the input reaches the code behind the lookup.
 */
export function* hostileRequests(
  route: Route,
  body: Schema | undefined,
  id: string | undefined
): Generator<Attempt> {
  const path = route.path.replace("{id}", id ?? "missing")
  if (route.path.includes("{id}")) {
    for (const hostile of hostileIds) {
      yield { path: route.path.replace("{id}", hostile), body: body && {} }
    }
  }
  for (const { name } of route.query) {
    for (const value of hostileQueryValues) {
      yield { path: `${path}?${name}=${encodeURIComponent(value)}` }
    }
    yield { path: `${path}?${name}=1&${name}=2` }
    yield { path: `${path}?${name}[]=1&${name}[a]=2` }
    yield { path: `${path}?${name}=%ff%fe` }
  }
  yield { path: `${path}?unknown=1&__proto__=1&&=`, body: body && {} }
  if (route.method === "GET") return

  for (const raw of hostileBodies) yield { path, raw }
  const valid = body ? validObject(body) : {}
  for (const type of contentTypes) {
    yield { path, body: valid, headers: { "content-type": type } }
  }
  yield { path, body: valid }
  for (const name of Object.keys(valid)) {
    const { [name]: _, ...rest } = validObject(body ?? {})
    yield { path, body: rest }
    for (const value of hostileValues) {
      yield { path, body: { ...validObject(body ?? {}), [name]: value } }
    }
  }
  yield { path, body: { ...validObject(body ?? {}), unknown: 1 } }
}

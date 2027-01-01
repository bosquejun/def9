import type { OperationListing } from "@def9/core/adapters"
import { z } from "zod"

import { transferOf } from "../transfers.ts"

const apiPrefix = "/api/v1"
const pathSegmentSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)

/** The last segment of an item route in Fastify's syntax. */
export const itemSegment = "/:id"

function generatedOperationPath(name: string) {
  return pathSegmentSchema.parse(
    name
      .replace(/([A-Z]+)([A-Z][a-z])/g, "$1-$2")
      .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
      .replaceAll("_", "-")
      .toLowerCase()
  )
}

export type RestMethod = ReturnType<OperationListing["operationMethod"]>
export type RestRoute = {
  method: RestMethod
  path: string
  transfer?: number | "download"
  /** Set for a webhook. The host passes its body as text, with these headers. */
  webhook?: { readonly headers: readonly string[] }
}

/** Where an operation is served. */
export type OperationRoute = {
  method: RestMethod
  /** The pathname, without the ID segment of an item route. */
  pathname: string
  /** Whether the record's ID follows the pathname. */
  item: boolean
}

/**
 * Maps each operation to its REST pathname and method. A feature with its own
 * base segment gets a prefix beside the module's.
 */
export function createRouteTable(runner: OperationListing) {
  pathSegmentSchema.parse(runner.id)
  const prefixOf = (segment = runner.collectionName) =>
    `${apiPrefix}/${pathSegmentSchema.parse(segment)}`
  const scopes = new Map<string, RestRoute[]>([
    [prefixOf(runner.apiBaseSegment), []],
  ])
  const operations = new Map<string, Map<string, string>>()
  const byOperation = new Map<string, OperationRoute>()
  for (const name of runner.operationNames) {
    const method = runner.operationMethod(name)
    const prefix = prefixOf(runner.operationBaseSegment(name))
    const definition = runner.operationDefinition(name)
    const path =
      definition?.path?.replace(/\/\{id\}$/, itemSegment) ??
      `/${generatedOperationPath(name)}`
    const pathname = path === "/" ? prefix : `${prefix}${path}`
    const methods = operations.get(pathname) ?? new Map<string, string>()
    if (methods.has(method)) {
      throw new Error(`Duplicate REST route: ${method} ${pathname}`)
    }
    methods.set(method, name)
    const item = pathname.endsWith(itemSegment)
    byOperation.set(name, {
      method,
      pathname: item ? pathname.slice(0, -itemSegment.length) : pathname,
      item,
    })
    operations.set(pathname, methods)
    const routes = scopes.get(prefix) ?? []
    scopes.set(prefix, routes)
    const transfer = definition && transferOf(definition.input)
    routes.push({
      ...(transfer ? { transfer } : {}),
      method,
      path,
      ...(definition && "webhook" in definition && definition.webhook
        ? { webhook: definition.webhook }
        : {}),
    })
  }
  // Hosts must choose a body reader for the very same route as dispatch.
  function match(pathname: string) {
    const exact = !pathname.endsWith(itemSegment) && operations.get(pathname)
    if (exact) return { methods: exact }
    const split = pathname.lastIndexOf("/")
    const segment = pathname.slice(split + 1)
    const methods = segment
      ? operations.get(pathname.slice(0, split) + itemSegment)
      : undefined
    return { methods, segment }
  }
  return {
    match,
    operations,
    byOperation,
    scopes: Array.from(scopes, ([prefix, routes]) => ({ prefix, routes })),
  }
}

/**
 * Whether a route creates a record, so it answers 201 with a Location: POST on
 * a collection, which is the root of a prefix or a path that lists a resource.
 */
export function createsRecord(
  { operations, scopes }: RouteTable,
  pathname: string,
  method: string
) {
  return (
    method === "POST" &&
    (scopes.some(({ prefix }) => prefix === pathname) ||
      operations.get(pathname)?.get("GET")?.endsWith(".list") ||
      operations.get(pathname)?.get("POST")?.endsWith(".create"))
  )
}

export type RouteTable = ReturnType<typeof createRouteTable>

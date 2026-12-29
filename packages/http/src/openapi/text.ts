import type { RestAdapter } from "../rest/adapter.ts"

type Route =
  ReturnType<RestAdapter["describeRoutes"]> extends Iterable<infer Described>
    ? Described
    : never

export function titleCase(name: string) {
  return (
    name
      .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
      .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
      .replace(/[-_.]+/g, " ")
      .trim()
      .replace(/\b[a-z]/g, (letter) => letter.toUpperCase())
      .replace(/\bApi\b/g, "API") || name
  )
}

/** The singular of a regular English plural. Other words come back unchanged. */
function singular(title: string) {
  if (/(?:ss|us|series|species)$/i.test(title)) return title
  if (/(?:movies|cookies|caches)$/i.test(title)) return title.slice(0, -1)
  if (/[^aeiou]ies$/i.test(title)) return `${title.slice(0, -3)}y`
  if (/(?:ss|us|x|z|ch|sh)es$/i.test(title)) return title.slice(0, -2)
  return title.replace(/s$/i, "")
}

/** Titles an operation without a label. A resource's `users.get` becomes "Get User". */
export function operationTitle(name: string) {
  const [resource, operation] = name.split(".")
  if (!operation) return titleCase(name)
  const records = titleCase(resource)
  if (operation === "list") return `List ${records}`
  if (operation === "getMany") return `Get Many ${records}`
  return `${titleCase(operation)} ${singular(records)}`
}

/** The badge that says who can call an operation. Scalar shows `x-badges`. */
export function accessBadge(
  moduleId: string,
  auth: Route["definition"]["auth"]
) {
  if (auth === "public") return { name: "Public" }
  if (auth === "authenticated") return { name: "Signed in" }
  return { name: `${moduleId}:${auth.name}` }
}

/** The badges of an operation, which also say when an app can open it to everyone. */
export function accessBadges(
  moduleId: string,
  auth: Route["definition"]["auth"]
) {
  const badge = accessBadge(moduleId, auth)
  return typeof auth === "object" && auth.visitors
    ? [badge, { name: "Can be open to visitors" }]
    : [badge]
}

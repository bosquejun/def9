import type { RestAdapter } from "../rest/adapter.ts"
import type { JsonSchema, objectShape } from "./json-schema.ts"

type Route =
  ReturnType<RestAdapter["describeRoutes"]> extends Iterable<infer Item>
    ? Item
    : never

/** The operation's fields that only some kinds of mutation have. */
export function mutationTraits({ definition }: Route) {
  return {
    idempotent: "idempotent" in definition && definition.idempotent === true,
    webhook: "webhook" in definition ? definition.webhook : undefined,
  }
}

/** Everything of an operation's input that isn't in the body, and the headers it takes. */
export function describeParameters(
  route: Route,
  shape: ReturnType<typeof objectShape>
) {
  const { method, item, tenant } = route
  const { idempotent, webhook } = mutationTraits(route)
  const { id, ...fields } = shape.properties ?? {}
  const parameters: (Record<string, unknown> & {
    schema: JsonSchema | boolean
  })[] = []
  if (item) {
    parameters.push({
      name: "id",
      in: "path",
      required: true,
      schema: id ?? { type: "string" },
    })
  }
  if (method === "GET") {
    const query = item ? fields : (shape.properties ?? {})
    for (const [name, schema] of Object.entries(query)) {
      parameters.push({
        name,
        in: "query",
        required: shape.required?.includes(name) ?? false,
        schema,
      })
    }
  }
  if (tenant) {
    parameters.push({
      name: "Def9-Tenant",
      in: "header",
      required: tenant === "required",
      description: "The tenant, such as an organization, the request acts in.",
      schema: { type: "string" },
    })
  }
  if (idempotent) {
    parameters.push({
      name: "Idempotency-Key",
      in: "header",
      required: false,
      description:
        "Your own name for this request, such as a UUID. Send the request again with the same key and input to get the first answer, instead of running the operation twice.",
      schema: { type: "string", minLength: 1, maxLength: 255 },
    })
  }
  for (const name of webhook?.headers ?? []) {
    parameters.push({
      name,
      in: "header",
      required: false,
      description: "Set by the service that sends the request.",
      schema: { type: "string" },
    })
  }
  return parameters
}

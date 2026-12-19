import { z } from "zod"

import { contractSchema, routeSegment, type Contract } from "./contract.ts"
import { isPermission } from "./permissions.ts"

const featureSchema = contractSchema.refine(
  ({ naming }) => naming === undefined,
  "Set naming in combineContracts(), since it describes the whole module"
)

export const combinedContractOptionsSchema = z.strictObject({
  api: contractSchema.shape.api,
  naming: contractSchema.shape.naming,
  entity: contractSchema.shape.entity,
  contracts: z
    .record(routeSegment, featureSchema)
    .refine(
      (contracts) => Object.keys(contracts).length > 0,
      "Combine at least one contract"
    )
    .describe(
      "Contracts from defineContract(), one per feature. The key names the feature and groups its operations in the API reference. A feature's api.baseSegment routes its operations outside the module's own base. Each operation name appears once. An error, permission, extension point or event may repeat with the same definition."
    ),
})

/** A contract for part of a module. The combined contract names the whole. */
type FeatureContract = Omit<Contract, "naming"> & {
  naming?: undefined
}

interface CombinedContractOptions {
  api?: Contract["api"]
  naming?: Contract["naming"]
  entity?: Contract["entity"]
  contracts: Readonly<Record<string, FeatureContract>>
}

type Field<Feature, Name extends string> = Feature extends {
  [Key in Name]: infer Value extends object
}
  ? Value
  : {}

type Intersect<Union> = (
  Union extends unknown ? (member: Union) => void : never
) extends (member: infer Intersection) => void
  ? Intersection
  : never

type Merge<Features, Name extends string> = Intersect<
  {
    [Feature in keyof Features]: Field<Features[Feature], Name>
  }[keyof Features]
>

type Flat<Value> = { [Key in keyof Value]: Value[Key] }

type OperationNames<Features> = {
  [Feature in keyof Features]: keyof Field<Features[Feature], "operations">
}[keyof Features]

/** Operation names that more than one feature defines. */
type RepeatedOperations<Features> = {
  [Feature in keyof Features]: keyof Field<Features[Feature], "operations"> &
    OperationNames<Omit<Features, Feature>>
}[keyof Features]

export type CombinedContract<Options extends { contracts: unknown }> = Omit<
  Options,
  "contracts"
> & {
  errors: Flat<Merge<Options["contracts"], "errors">>
  permissions: Flat<Merge<Options["contracts"], "permissions">>
  extensionPoints: Flat<Merge<Options["contracts"], "extensionPoints">>
  events: Flat<Merge<Options["contracts"], "events">>
  operations: Flat<Merge<Options["contracts"], "operations">>
  features: {
    [Feature in keyof Options["contracts"]]: {
      operations: string[]
      baseSegment?: string
    }
  }
}

/** Whether two parsed definitions have the same fields, comparing Zod schemas by identity. */
function sameFields(first: object, second: object) {
  const keys = new Set([...Object.keys(first), ...Object.keys(second)])
  return [...keys].every(
    (key) => Reflect.get(first, key) === Reflect.get(second, key)
  )
}

/** Adds definitions to a record. A repeated name must carry the same definition. */
function mergeDefinitions<Definition extends object>(
  label: string,
  target: Record<string, Definition>,
  source: Readonly<Record<string, Definition>> = {}
) {
  for (const [name, definition] of Object.entries(source)) {
    const existing = Object.hasOwn(target, name) ? target[name] : undefined
    if (existing && !sameFields(existing, definition)) {
      throw new Error(
        `Combined contracts define ${label}${name} differently. Share one definition between them.`
      )
    }
    target[name] = definition
  }
}

type Permissions = NonNullable<Contract["permissions"]>

function mergePermissions(target: Permissions, source: Permissions = {}) {
  for (const [name, entry] of Object.entries(source)) {
    const existing = Object.hasOwn(target, name) ? target[name] : undefined
    if (!existing || isPermission(entry) || isPermission(existing)) {
      mergeDefinitions("permission ", target, { [name]: entry })
      continue
    }
    const group = { ...existing }
    mergeDefinitions(`permission ${name}.`, group, entry)
    target[name] = group
  }
}

/**
 * Combines one contract per feature into the module's contract. Operation
 * names must be unique across the features.
 * @param options Module-wide naming and the feature contracts to combine.
 */
export function combineContracts<const Options extends CombinedContractOptions>(
  options: Options &
    CombinedContractOptions &
    ([keyof Options["contracts"]] extends [never]
      ? { contracts: never }
      : [RepeatedOperations<NoInfer<Options>["contracts"]>] extends [never]
        ? unknown
        : { contracts: never })
): CombinedContract<Options> {
  const { contracts, ...shared } = combinedContractOptionsSchema.parse(options)
  const errors: NonNullable<Contract["errors"]> = {}
  const permissions: Permissions = {}
  const extensionPoints: NonNullable<Contract["extensionPoints"]> = {}
  const events: NonNullable<Contract["events"]> = {}
  const operations: Contract["operations"] = {}
  const features: NonNullable<Contract["features"]> = {}
  for (const [feature, contract] of Object.entries(contracts)) {
    features[feature] = {
      operations: Object.keys(contract.operations),
      baseSegment: contract.api?.baseSegment,
    }
    mergeDefinitions("error ", errors, contract.errors)
    mergePermissions(permissions, contract.permissions)
    for (const [name, point] of Object.entries(
      contract.extensionPoints ?? {}
    )) {
      const existing = Object.hasOwn(extensionPoints, name)
        ? extensionPoints[name]
        : undefined
      if (existing && existing !== point) {
        throw new Error(
          `Combined contracts define extension point ${name} differently. Share one extension() between them.`
        )
      }
      extensionPoints[name] = point
    }
    for (const [name, entry] of Object.entries(contract.events ?? {})) {
      if (Object.hasOwn(events, name) && events[name] !== entry) {
        throw new Error(
          `Combined contracts define event ${name} differently. Share one event() between them.`
        )
      }
      events[name] = entry
    }
    for (const [name, operation] of Object.entries(contract.operations)) {
      if (Object.hasOwn(operations, name)) {
        throw new Error(`Combined contracts both define operation ${name}`)
      }
      operations[name] = operation
    }
  }
  return contractSchema.parse({
    ...shared,
    errors,
    permissions,
    extensionPoints,
    events,
    operations,
    features,
  }) as unknown as CombinedContract<Options>
}

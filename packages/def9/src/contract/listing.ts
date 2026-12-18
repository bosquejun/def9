import { pluralName } from "../data/naming.ts"
import type { Contract } from "./contract.ts"
import { flattenOperations } from "./resource.ts"

/**
 * Lists a contract's operations with what an adapter needs to route them. The
 * module runner and remote clients share it, so both derive the same routes.
 * @param id The module's ID, which names its collection unless the contract does.
 */
export function listOperations(
  id: string,
  contract: Pick<Contract, "api" | "naming" | "features" | "operations">
) {
  const definitions = new Map(flattenOperations(contract.operations))

  function featureOf(operation: string) {
    const [key] = operation.split(".")
    return Object.entries(contract.features ?? {}).find(([, { operations }]) =>
      operations.includes(key)
    )
  }

  return {
    id,
    collectionName: contract.naming?.plural ?? pluralName(id),
    apiBaseSegment: contract.api?.baseSegment,
    operationNames: Object.freeze([...definitions.keys()]),
    operationDefinition(name: string) {
      return definitions.get(name)
    },
    /** The feature that declares the operation, in a contract from combineContracts(). */
    operationFeature(name: string) {
      return featureOf(name)?.[0]
    },
    /** The REST base of the operation, when its feature or the contract sets one. */
    operationBaseSegment(name: string) {
      return featureOf(name)?.[1].baseSegment ?? contract.api?.baseSegment
    },
    operationMethod(name: string) {
      const operation = definitions.get(name)
      return operation && "method" in operation
        ? operation.method
        : ("GET" as const)
    },
  }
}

export type OperationListing = ReturnType<typeof listOperations>

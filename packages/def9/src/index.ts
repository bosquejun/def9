// Contract, module, and app configuration API for module and app authors.
// Migration helpers live in @def9/core/migrations, provider contracts for database,
// framework, and auth adapters in @def9/core/adapters, and the runtime in @def9/core/server.
export { type AuthUser } from "./app/auth.ts"
export {
  defaultTenantId,
  tenantHeader,
  type Tenant,
  type TenantScope,
} from "./app/tenant.ts"
export { idempotencyHeader } from "./idempotency/rules.ts"
export { bind, type Binding } from "./app/bindings.ts"
export { defineConfig, type AppConfig } from "./app/config.ts"
export { on, type Listener, type ListenerContext } from "./app/listeners.ts"
export { defineLogger } from "./app/logger.ts"
export {
  defineEnv,
  envBoolean,
  envInt,
  type EnvDefinition,
  type EnvIssue,
} from "./app/env.ts"
export { before, type Addition } from "./contract/additions.ts"
export {
  isError,
  type ContractErrors,
  type ExtensionDetails,
  type GapDetails,
  type InputArguments,
  type OperationErrors,
  type OperationMeta,
  type OperationReference,
  type PageMeta,
  type ValidationDetails,
} from "./contract/calls.ts"
export { combineContracts, type CombinedContract } from "./contract/combine.ts"
export { defineContract, type Contract } from "./contract/contract.ts"
export { defineEntity } from "./contract/entity.ts"
export { event, type EventDefinition } from "./contract/events.ts"
export {
  gap,
  type CallGap,
  type Gap,
  type GapContext,
  type GapImplementation,
} from "./contract/gaps.ts"
export {
  Def9Error,
  error,
  type ErrorDefinition,
  type ErrorKind,
  type ReservedErrorCode,
} from "./contract/errors.ts"
export {
  defineModule,
  type InstallableModule,
  type InstalledModule,
  type Module,
  type ModuleOptions,
} from "./contract/module.ts"
export { webhook } from "./contract/webhook.ts"
export {
  mutation,
  query,
  successOutput,
  type Mutation,
  type Operation,
  type Query,
} from "./contract/operations.ts"
export {
  crud,
  definePermissions,
  permissionSchema,
  declaresPermission,
  type ModulePermissions,
  type Permission,
} from "./contract/permissions.ts"
export {
  resource,
  type Resource,
  type ResourceDefinition,
  type ResourceOperationName,
} from "./contract/resource.ts"
export {
  ipGroup,
  rateLimitSchema,
  type OperationRateLimit,
  type RateLimit,
} from "./rate-limit/rules.ts"
export { memoryRateLimit } from "./rate-limit/store.ts"
export { memoryCache } from "./cache/store.ts"
export { memoryJobs } from "./jobs/store.ts"
export { createId, id } from "./data/id.ts"
export { searchInput } from "./data/search.ts"

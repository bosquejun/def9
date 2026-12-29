import type { MigrationProvider } from "kysely/migration"
import { z } from "zod"

import { databaseCodecsSchema } from "../data/codecs.ts"
import type { Conditions } from "../data/conditions.ts"
import type { ModelReadOptions } from "../data/model-access.ts"
import { envDefinitionSchema } from "./env.ts"
import type { Logger } from "./logger.ts"
import type { SiteMount } from "./site.ts"
import type { publicFilesSchema, Module } from "../contract/module.ts"
import type { Table } from "../schema/tables.ts"
import type { ModuleRunner } from "../server/runner.ts"

type Awaitable<Value> = Value | Promise<Value>

function callback<Callback>() {
  return z.custom<Callback>((value) => typeof value === "function")
}

/** The tables that record which migrations have run. */
export type MigrationLedger = {
  migrationTableName: string
  migrationLockTableName: string
}

const rowOperationFields = {
  findMany: callback<
    (table: string, options: ModelReadOptions) => Awaitable<unknown>
  >()
    .optional()
    .describe(
      "Read selected columns from a model table with optional filtering, ordering, and a row limit."
    ),
  insert: callback<
    (table: string, row: Record<string, unknown>) => Awaitable<unknown>
  >()
    .optional()
    .describe("Insert one validated row into a model table."),
  update: callback<
    (
      table: string,
      where: Conditions,
      values: Record<string, unknown>
    ) => Awaitable<number>
  >()
    .optional()
    .describe(
      "Update the given columns of the rows meeting every condition. Returns the number of rows changed."
    ),
  delete: callback<(table: string, where: Conditions) => Awaitable<number>>()
    .optional()
    .describe(
      "Delete the rows meeting every condition. Returns the number of rows deleted."
    ),
}
const rowOperationsSchema = z.object(rowOperationFields)
/** The reads and writes of a connection, or of a transaction on it. */
export type RowOperations = z.infer<typeof rowOperationsSchema>

export const databaseConnectionSchema = z
  .looseObject({
    close: callback<() => Awaitable<void>>().describe(
      "Close the connection and release database resources."
    ),
    ping: callback<() => Awaitable<void>>()
      .optional()
      .describe(
        "Make the smallest read that reaches the database, and throw if it fails. The health check calls it."
      ),
    codecs: databaseCodecsSchema.optional(),
    ...rowOperationFields,
    transaction: callback<
      (run: (database: RowOperations) => Promise<void>) => Promise<void>
    >()
      .optional()
      .describe(
        "Run the callback in one transaction, with row operations that belong to it. Commit when it resolves and roll back when it rejects. Transactions must behave as if they ran one at a time. An adapter may run the callback again to make that so, and only the last run may be stored."
      ),
    migrate: callback<
      (provider: MigrationProvider, ledger?: MigrationLedger) => Awaitable<void>
    >()
      .optional()
      .describe(
        "Apply pending migrations from a Kysely migration provider, recording them in the given ledger tables when supplied."
      ),
    describeTables: callback<() => Awaitable<readonly Table[]>>()
      .optional()
      .describe(
        "List every table with its columns and indexes, without changing the database."
      ),
    pendingMigrations: callback<
      (
        provider: MigrationProvider,
        ledger?: MigrationLedger
      ) => Awaitable<readonly string[]>
    >()
      .optional()
      .describe(
        "List the provider's migrations that the ledger doesn't record, in order, without changing the database."
      ),
  })
  .describe("Open database connection and the operations available to Def9.")

export type DatabaseConnection = z.infer<typeof databaseConnectionSchema>

export const databaseProviderSchema = z
  .strictObject({
    open: callback<() => Awaitable<DatabaseConnection>>().describe(
      "Open the database connection at app startup."
    ),
    openTemporary: callback<() => Awaitable<DatabaseConnection>>()
      .optional()
      .describe(
        "Open an empty database that disappears when closed. Def9 replays migrations in it to generate new ones."
      ),
    migrations: z
      .custom<MigrationProvider>(
        (value) =>
          typeof value === "object" &&
          value !== null &&
          "getMigrations" in value &&
          typeof value.getMigrations === "function"
      )
      .optional()
      .describe(
        "Kysely migration provider that Def9 runs before any module's migrations."
      ),
    env: envDefinitionSchema.optional(),
  })
  .describe("Adapter that provides a database connection to the application.")

export type DatabaseProvider = z.infer<typeof databaseProviderSchema>

export const frameworkRuntimeSchema = z
  .strictObject({
    mount: callback<
      (modules: readonly ModuleRunner[]) => Awaitable<void>
    >().describe("Register the installed modules with the host framework."),
    start: callback<() => Awaitable<string>>().describe(
      "Start the host and return its listening address."
    ),
    close: callback<() => Awaitable<void>>().describe(
      "Stop the host and release framework resources."
    ),
  })
  .describe("Lifecycle of a host framework controlled by Def9.")

export type FrameworkRuntime = z.infer<typeof frameworkRuntimeSchema>

/** The admin's path, with its built files or the dev server that has them. */
export type AdminMount = { path: string } & (
  { directory: string } | { redirect: string }
)

export type FrameworkContext = {
  logger: Logger
  /** Other origins whose pages may send writes, from `security.allowedOrigins`. */
  allowedOrigins?: readonly string[]
  /** Whether browsers may call the app from those origins, from `security.cors`. */
  cors?: boolean
  /**
   * Throws the reason when the app can't serve requests. Tell callers only
   * that it can't, and log the reason.
   */
  checkHealth?: () => Promise<void>
  publicFiles?: z.output<typeof publicFilesSchema>
  /** Where the admin is, when one is installed and built. */
  admin?: AdminMount
  /**
   * The modules' own browser apps. Find the one a URL belongs to with
   * `findSite()`, and only once no route of the app matches.
   */
  sites?: readonly SiteMount[]
}

export const frameworkProviderSchema = z
  .strictObject({
    create: callback<
      (context?: FrameworkContext) => FrameworkRuntime
    >().describe(
      "Construct a host runtime with the app logger and security settings."
    ),
    onDemand: z
      .literal(true)
      .optional()
      .describe(
        "Set by a host whose first request starts the app, once for each copy of it. Startup then skips what an operator does once: comparing the tables with every migration, serving the admin and the modules' sites, and reporting usage."
      ),
    developToken: z
      .string()
      .min(32)
      .optional()
      .describe(
        "Set by a host that restarts the app while someone develops it: a secret that stays the same, so the first admin's setup token does too. Never set it in production."
      ),
    env: envDefinitionSchema.optional(),
  })
  .describe("Adapter that creates a host framework runtime.")

export type FrameworkProvider = z.infer<typeof frameworkProviderSchema>

/** A framework that Def9 doesn't start, because it starts Def9 itself. */
export const outerFrameworkSchema = z
  .strictObject({
    startsDef9: z.literal(true),
    name: z
      .string()
      .min(1)
      .describe("The framework's name, for messages, such as Next.js."),
    commands: z
      .string()
      .min(1)
      .describe("What starts the app instead, such as next dev or next start."),
    settings: z
      .unknown()
      .optional()
      .describe("The adapter's own parsed options, which only it reads."),
    env: envDefinitionSchema.optional(),
  })
  .describe("Adapter for a framework that runs Def9 inside its own server.")

export type OuterFramework = z.infer<typeof outerFrameworkSchema>

export type HandlerRegistration = {
  module: Module
  handlers: unknown
  gaps?: unknown
  jobs?: unknown
  adds?: unknown
}

export type AppSetup<Provider extends DatabaseProvider | undefined> =
  (context: {
    logger: Logger
    database: Provider extends DatabaseProvider
      ? Awaited<ReturnType<Provider["open"]>>
      : undefined
  }) => Awaitable<readonly HandlerRegistration[]>

export const appSetupSchema = callback<
  (context: never) => Awaitable<readonly HandlerRegistration[]>
>().describe(
  "Startup hook that receives the configured database and returns handler registrations."
)

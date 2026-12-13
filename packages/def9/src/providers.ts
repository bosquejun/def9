import { z } from "zod"

import type { ModelReadOptions } from "./model-access.js"
import type { Module } from "./schemas.js"
import type { ModuleRunner } from "./server.js"

type Awaitable<Value> = Value | Promise<Value>

function callback<Callback>() {
  return z.custom<Callback>((value) => typeof value === "function")
}

export const databaseConnectionSchema = z.looseObject({
  close: callback<() => Awaitable<void>>(),
  findMany:
    callback<
      (table: string, options: ModelReadOptions) => Awaitable<unknown>
    >().optional(),
  migrate:
    callback<
      (moduleId: string, id: string, definition: unknown) => Awaitable<void>
    >().optional(),
})

export type DatabaseConnection = z.infer<typeof databaseConnectionSchema>

export const databaseProviderSchema = z.strictObject({
  open: callback<() => Awaitable<DatabaseConnection>>(),
})

export type DatabaseProvider = z.infer<typeof databaseProviderSchema>

export const frameworkRuntimeSchema = z.strictObject({
  mount: callback<(modules: readonly ModuleRunner[]) => Awaitable<void>>(),
  start: callback<() => Awaitable<string>>(),
  close: callback<() => Awaitable<void>>(),
})

export type FrameworkRuntime = z.infer<typeof frameworkRuntimeSchema>

export const frameworkProviderSchema = z.strictObject({
  create: callback<() => FrameworkRuntime>(),
})

export type FrameworkProvider = z.infer<typeof frameworkProviderSchema>

export type HandlerRegistration = { module: Module; handlers: unknown }

export type AppSetup<Provider extends DatabaseProvider | undefined> =
  (context: {
    database: Provider extends DatabaseProvider
      ? Awaited<ReturnType<Provider["open"]>>
      : undefined
  }) => Awaitable<readonly HandlerRegistration[]>

export const appSetupSchema =
  callback<(context: never) => Awaitable<readonly HandlerRegistration[]>>()

import { z } from "zod"

/** Modules a report may name. Any other is only counted. */
export const builtInModules = [
  "admin",
  "auth",
  "billing",
  "organizations",
  "plan-limits",
] as const
export type BuiltInModule = (typeof builtInModules)[number]

/** Whose screen it is. `home` is the admin's own, `custom` any other module's. */
export const screenOwners = [...builtInModules, "home", "custom"] as const
export type ScreenOwner = (typeof screenOwners)[number]

const environment = z.enum(["development", "production"])

/**
 * Everything a report can say. Strict, so a field that isn't listed here can't
 * be sent. Keep the docs page about usage data in step with it.
 */
export const eventSchema = z.discriminatedUnion("name", [
  z.strictObject({
    name: z.literal("cli command"),
    properties: z.strictObject({
      command: z
        .string()
        .regex(/^[a-z]+(?: [a-z]+)?$/)
        .describe("The command's name, without its arguments."),
      outcome: z
        .enum(["started", "succeeded", "failed"])
        .describe("How it ended. def9 develop only reports that it started."),
    }),
  }),
  z.strictObject({
    name: z.enum(["app started", "app running"]),
    properties: z.strictObject({
      environment,
      modules: z
        .array(z.enum(builtInModules))
        .describe("Def9's own modules that the app installed."),
      customModules: z
        .int()
        .min(0)
        .describe("How many other modules it has, without their names."),
    }),
  }),
  z.strictObject({
    name: z.literal("admin used"),
    properties: z.strictObject({
      environment,
      screens: z
        .partialRecord(z.enum(screenOwners), z.int().min(1))
        .describe("How often each module's screens were opened."),
    }),
  }),
])
export type UsageEvent = z.infer<typeof eventSchema>

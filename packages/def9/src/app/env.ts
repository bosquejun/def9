import { z } from "zod"

type EnvSource = Readonly<Record<string, string | undefined>>
type EnvShape = Record<string, z.ZodType>

const envNameSchema = z
  .string()
  .regex(
    /^[A-Z][A-Z0-9_]*$/,
    "Expected an uppercase environment variable name, such as DEF9_AUTH_PEPPER"
  )
const definitions = new WeakSet<object>()

function processEnv(): EnvSource {
  return globalThis.process?.env ?? {}
}

/** An empty variable counts as unset, so `FOO=` in a .env file means "use the default". */
function rawValue(env: EnvSource, name: string) {
  const value = env[name]
  return value === "" ? undefined : value
}

/** A problem with one declared variable. It names the variable and never carries its value. */
export type EnvIssue = {
  name: string
  message: string
  /** Whether the variable is required but not set, rather than invalid. */
  unset?: boolean
}

export type EnvDefinition<Shape extends EnvShape = EnvShape> = Readonly<{
  /** Zod schema for the declared variables, keyed by name. */
  schema: z.ZodObject<Shape>
  /** Declared variable names. */
  names: readonly string[]
  /**
   * The variables that are set and valid. Unset and invalid ones are left out,
   * so callers fall back to their defaults; config validation reports the
   * invalid ones together.
   */
  values(env?: EnvSource): Partial<z.output<z.ZodObject<Shape>>>
  /** Every declared variable that is invalid, or required and unset. */
  check(env?: EnvSource): EnvIssue[]
}>

/**
 * Declares the environment variables a module, provider, or app reads, each
 * with a Zod schema for its string value. Def9 checks every declaration when
 * the config is validated and lists all problems at once. Mark optional
 * variables with `.optional()`.
 */
export function defineEnv<const Shape extends EnvShape>(
  shape: Shape
): EnvDefinition<Shape> {
  for (const name of Object.keys(shape)) envNameSchema.parse(name)
  const schema = z.object(shape)
  const fields = Object.entries(shape)
  const definition: EnvDefinition<Shape> = Object.freeze({
    schema,
    names: Object.freeze(Object.keys(shape)),
    values(env = processEnv()) {
      const values: Record<string, unknown> = {}
      for (const [name, field] of fields) {
        const raw = rawValue(env, name)
        if (raw === undefined) continue
        const parsed = field.safeParse(raw)
        if (parsed.success && parsed.data !== undefined) {
          values[name] = parsed.data
        }
      }
      return values as Partial<z.output<z.ZodObject<Shape>>>
    },
    check(env = processEnv()) {
      const issues: EnvIssue[] = []
      for (const [name, field] of fields) {
        const raw = rawValue(env, name)
        const parsed = field.safeParse(raw)
        if (parsed.success) continue
        issues.push({
          name,
          // Zod issue messages describe the rule, not the input, so a secret
          // value never reaches logs.
          message: parsed.error.issues.map(({ message }) => message).join("; "),
          ...(raw === undefined ? { unset: true } : {}),
        })
      }
      return issues
    },
  })
  definitions.add(definition)
  return definition
}

export const envDefinitionSchema = z
  .custom<EnvDefinition>(
    (value) =>
      typeof value === "object" && value !== null && definitions.has(value),
    "Expected an env declaration from defineEnv()"
  )
  .describe(
    "Environment variables this part of the app reads, declared with defineEnv(). Def9 validates them with the config."
  )

/** Parses `true`/`false`, `1`/`0`, `yes`/`no`, or `on`/`off`. */
export const envBoolean = z.stringbool()

/** Parses a whole number within a range. */
export function envInt(range: { min: number; max: number }) {
  return z.coerce.number().int().min(range.min).max(range.max)
}

/** Set by `def9 build` while it reads the config to bundle the admin. */
const buildingVariable = "DEF9_CLI_BUILDING"

/** Checks every declaration together, reporting each variable once. */
export function checkEnv(
  declarations: readonly (EnvDefinition | undefined)[],
  env: EnvSource = processEnv()
) {
  // A build machine shouldn't need the app's secrets. The app checks them when
  // it starts.
  const building = env[buildingVariable] === "1"
  const seen = new Set<string>()
  const issues: EnvIssue[] = []
  for (const declaration of declarations) {
    for (const issue of declaration?.check(env) ?? []) {
      if (seen.has(issue.name) || (building && issue.unset)) continue
      seen.add(issue.name)
      issues.push(issue)
    }
  }
  return issues
}

/** `DEF9_` variables that are set but that no declaration names, which usually means a typo. */
export function undeclaredEnv(
  declarations: readonly (EnvDefinition | undefined)[],
  env: EnvSource = processEnv()
) {
  const declared = new Set(
    declarations.flatMap((declaration) => declaration?.names ?? [])
  )
  return Object.keys(env)
    .filter((name) => name.startsWith("DEF9_") && !declared.has(name))
    .sort()
}

/** Variables the core reads about the app's database. */
export const databaseEnv = defineEnv({
  DEF9_DATABASE_MIGRATIONS: z
    .enum(["apply", "check"])
    .optional()
    .describe(
      "What startup does with pending migrations: apply them, or check and refuse to start. Defaults to check when NODE_ENV is production, else apply."
    ),
})

/** Variables the core reads about the app itself. */
export const appEnv = defineEnv({
  DEF9_APP_URL: z
    .url({ protocol: /^https?$/ })
    .optional()
    .describe(
      "Public address of the app, such as https://app.example.com, for the links it logs. Without it, a link leaves the address out."
    ),
})

/**
 * Variables that turn Def9's usage data off. `@def9/telemetry` reads them
 * itself, because the CLI does too, and takes any other value as a yes.
 */
export const telemetryEnv = defineEnv({
  DEF9_TELEMETRY_DISABLED: z
    .string()
    .optional()
    .describe(
      "Turns off the anonymous usage data that Def9 collects, when set to true. Defaults to false."
    ),
  DEF9_TELEMETRY_DEBUG: z
    .string()
    .optional()
    .describe(
      "Prints the usage data instead of sending it, when set to true. Defaults to false."
    ),
})

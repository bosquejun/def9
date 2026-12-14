import { z } from "zod"

const logLevelSchema = z.enum([
  "trace",
  "debug",
  "info",
  "warn",
  "error",
  "fatal",
])
const logFieldsSchema = z.record(z.string(), z.unknown())
const logRecordSchema = z.strictObject({
  level: logLevelSchema,
  message: z.string(),
  fields: logFieldsSchema,
})

export type LogLevel = z.infer<typeof logLevelSchema>
export type LogFields = z.infer<typeof logFieldsSchema>
export type LogRecord = z.infer<typeof logRecordSchema>

export const loggerAdapterSchema = z.strictObject({
  write: z.custom<(record: LogRecord) => void>(
    (value) => typeof value === "function",
    "Expected a log writer"
  ),
})
export type LoggerAdapter = z.infer<typeof loggerAdapterSchema>

/** Defines a synchronous destination for structured Def9 logs. */
export function defineLogger(adapter: LoggerAdapter): LoggerAdapter {
  return loggerAdapterSchema.parse(adapter)
}

type LogMethod = (message: string, fields?: LogFields) => void

export type Logger = Readonly<
  Record<LogLevel, LogMethod> & {
    child(fields: LogFields): Logger
  }
>

const consoleMethods = {
  trace: "debug",
  debug: "debug",
  info: "log",
  warn: "warn",
  error: "error",
  fatal: "error",
} as const satisfies Record<LogLevel, keyof Console>

const consoleAdapter = defineLogger({
  write({ level, message, fields }) {
    const output = consoleMethods[level]
    const { err, ...context } = fields
    const args = err === undefined ? [message] : [message, err]
    if (Object.keys(context).length) args.push(context)
    console[output](...args)
  },
})

/** Creates a structured logger. Child bindings are carried with each record. */
export function createLogger(adapter: LoggerAdapter = consoleAdapter): Logger {
  loggerAdapterSchema.parse(adapter)
  return scopedLogger(adapter, {})
}

function scopedLogger(adapter: LoggerAdapter, bindings: LogFields): Logger {
  function at(level: LogLevel): LogMethod {
    return (message, fields) => {
      try {
        adapter.write({ level, message, fields: { ...fields, ...bindings } })
      } catch {
        // Log delivery must not change the outcome of application code.
      }
    }
  }

  return Object.freeze({
    trace: at("trace"),
    debug: at("debug"),
    info: at("info"),
    warn: at("warn"),
    error: at("error"),
    fatal: at("fatal"),
    child: (fields: LogFields) =>
      scopedLogger(adapter, { ...fields, ...bindings }),
  })
}

type PinoWriter = Record<LogLevel, (fields: LogFields, message: string) => void>
const pinoWriterSchema = z.custom<PinoWriter>(
  (value) =>
    typeof value === "object" &&
    value !== null &&
    logLevelSchema.options.every(
      (level) => typeof Reflect.get(value, level) === "function"
    ),
  "Expected a Pino-compatible logger"
)

/** Adapts Pino or another logger with Pino's structured logging methods. */
export function pinoLogger(logger: PinoWriter): LoggerAdapter {
  pinoWriterSchema.parse(logger)
  return defineLogger({
    write: ({ level, message, fields }) => logger[level](fields, message),
  })
}

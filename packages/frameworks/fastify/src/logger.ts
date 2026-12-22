import { format } from "node:util"

import type { LogFields, LogLevel } from "@def9/core/adapters"
import type { Logger } from "@def9/core/server"
import type { FastifyBaseLogger } from "fastify"

const levels = ["trace", "debug", "info", "warn", "error", "fatal", "silent"]

function safeFields(input: object): LogFields {
  const { req, res, ...fields }: LogFields = { ...input }
  if (typeof req === "object" && req !== null) {
    const url = Reflect.get(req, "url")
    fields.req = {
      method: Reflect.get(req, "method"),
      path: typeof url === "string" ? url.split("?")[0] : undefined,
    }
  }
  if (typeof res === "object" && res !== null) {
    fields.res = { statusCode: Reflect.get(res, "statusCode") }
  }
  return fields
}

/** Sends Fastify's host logs to a Def9 logger. */
export function toFastifyLogger(logger: Logger): FastifyBaseLogger {
  function bridge(destination: Logger, level: string): FastifyBaseLogger {
    const result: FastifyBaseLogger = {
      level,
      child: (bindings, options) =>
        bridge(
          destination.child(safeFields(bindings)),
          options?.level ?? result.level
        ),
      trace: at("trace"),
      debug: at("debug"),
      info: at("info"),
      warn: at("warn"),
      error: at("error"),
      fatal: at("fatal"),
      silent() {},
    }
    return result

    function at(level: LogLevel): FastifyBaseLogger[LogLevel] {
      return (first: unknown, ...args: unknown[]) => {
        if (levels.indexOf(level) < levels.indexOf(result.level)) return
        if (typeof first !== "object" || first === null) {
          destination[level](format(first, ...args))
          return
        }
        const fields =
          first instanceof Error ? { err: first } : safeFields(first)
        const message = args.length
          ? format(...args)
          : first instanceof Error
            ? first.message
            : ""
        destination[level](message, fields)
      }
    }
  }

  return bridge(logger, "trace")
}

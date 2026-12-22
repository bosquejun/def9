import { createLogger, type Logger } from "@def9/core/server"

/** Where an unexpected error happened, so a log line can be matched to the response. */
export type RestErrorContext = {
  /** The `requestId` the 500 response returned to the caller. */
  requestId: string
  moduleId: string
  /** The operation that was running, when routing reached one. */
  operation?: string
  method: string
  path: string
}

/** Receives errors the REST adapter turns into `500 INTERNAL` responses. */
export type RestErrorReporter = (
  error: unknown,
  context: RestErrorContext
) => void

export function logRestErrors(logger: Logger): RestErrorReporter {
  return (err, context) => {
    const where = context.operation
      ? `${context.moduleId}.${context.operation}`
      : context.moduleId
    logger.error(
      `Def9 ${context.method} ${context.path} (${where}) failed with request ID ${context.requestId}:`,
      { ...context, err }
    )
  }
}
/** Writes the error, its cause chain, and the request ID to standard error. */
export const consoleErrorReporter = logRestErrors(createLogger())

import { createId } from "@def9/core"
import type { Logger } from "@def9/core/server"
import { z } from "zod"

import { errorResponse, successResponse } from "./envelopes.ts"

/** Where hosts serve the health check. It is outside `/api/v1` because it isn't part of the app's API. */
export const healthPath = "/api/health"

export const healthSchema = z.strictObject({ status: z.literal("ok") })

/**
 * Answers the health route. Callers learn only whether the app can serve
 * requests. The reason it can't is logged under the response's request ID.
 */
export function createHealthHandler({
  check,
  logger,
}: {
  check: () => Promise<void>
  logger: Logger
}) {
  return async (method: string): Promise<Response> => {
    const requestId = createId("req")
    const response = await answer(method, requestId)
    response.headers.set("x-request-id", requestId)
    response.headers.set("cache-control", "no-store")
    return response
  }

  async function answer(method: string, requestId: string) {
    if (method !== "GET" && method !== "HEAD") {
      const response = errorResponse(
        405,
        "METHOD_NOT_ALLOWED",
        "Method not allowed",
        undefined,
        requestId
      )
      response.headers.set("allow", "GET, HEAD")
      return response
    }
    try {
      await check()
    } catch (err) {
      logger.error(
        `Def9: ${healthPath} answered 503, so the app is unhealthy`,
        {
          method,
          path: healthPath,
          requestId,
          status: 503,
          err,
        }
      )
      return errorResponse(
        503,
        "UNAVAILABLE",
        "The app can't serve requests right now.",
        undefined,
        requestId
      )
    }
    // Not logged: monitors call this every few seconds, which would bury the rest.
    return successResponse(healthSchema.parse({ status: "ok" }))
  }
}

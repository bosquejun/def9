import {
  sessionCookieName,
  sessionCookieNames,
  tenantHeader,
  type SessionEffect,
} from "@def9/core/adapters"
import type { Caller } from "@def9/core/server"
import { isAllowedOrigin, restEnv } from "@def9/http"
import { cookies, headers } from "next/headers"
import { unstable_rethrow } from "next/navigation"

import { remember } from "./request-memory.ts"
import type { Running } from "./running.ts"

type RequestHeaders = Awaited<ReturnType<typeof headers>>
type CookieStore = Awaited<ReturnType<typeof cookies>>

async function readRequest(operation: string) {
  try {
    return { sent: await headers(), store: await cookies() }
  } catch (error) {
    // Next.js throws to stop a prerender too, which has to reach it.
    unstable_rethrow(error)
    throw new Error(
      `${operation} runs as the visitor, and there is no visitor here. In a "use cache" function or outside a request, call a public operation with .asPublic(), or name who it runs as with .as(user) or .asSystem(reason).`,
      { cause: error }
    )
  }
}

/**
 * The cookies as they are now, so a page that Next.js renders right after a
 * sign-in belongs to the new session. A session cookie sent twice stays as it
 * came, because the core then trusts neither.
 */
function currentCookies(sent: RequestHeaders, store: CookieStore) {
  const raw = sent.get("cookie") ?? ""
  const names = raw.split(";").map((part) => part.trim().split("=")[0])
  const twice = Object.values(sessionCookieNames).some(
    (name) => names.filter((candidate) => candidate === name).length > 1
  )
  return twice ? raw : store.toString()
}

function saveSession(
  store: CookieStore,
  effect: SessionEffect,
  secure: boolean
) {
  const options = {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure,
  } as const
  const name = sessionCookieName(secure)
  if (effect) {
    const expires = new Date(effect.expiresAt)
    store.set(name, effect.token, { ...options, expires })
  } else {
    store.set(name, "", { ...options, maxAge: 0 })
  }
}

/** Resolves who sent the current request, once for a page. */
export async function currentCaller(
  { app, settings, connection }: Running,
  operation: string
): Promise<Caller> {
  const { sent, store } = await readRequest(operation)
  const { ip, secure: https } = connection(sent)
  const secure =
    https ||
    (settings.secureCookies ?? restEnv.values().DEF9_SECURE_COOKIES ?? true)
  return remember("visitor", () =>
    app.caller(
      {
        authorization: sent.get("authorization") ?? undefined,
        cookie: currentCookies(sent, store),
        secure,
        ip,
        userAgent: sent.get("user-agent")?.slice(0, 512),
        tenant: sent.get(tenantHeader) ?? undefined,
      },
      { onSession: (effect) => saveSession(store, effect, secure) }
    )
  )
}

/** Refuses a change that another site's page started, as the API does. */
export async function checkOrigin(
  { connection }: Running,
  operation: string,
  allowedOrigins: readonly string[]
) {
  const { sent } = await readRequest(operation)
  const { host, secure } = connection(sent)
  const url = new URL(`${secure ? "https" : "http"}://${host}`)
  const request = { method: "POST", url: url.href, headers: sent }
  if (!isAllowedOrigin(request, url, allowedOrigins)) {
    throw new Error(
      `${operation} was called for a request from another site. Add its origin to security.allowedOrigins to allow it.`
    )
  }
}

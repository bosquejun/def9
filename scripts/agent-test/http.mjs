// Calls the app under test as different people.
import { request as open } from "node:http"
import { setTimeout as delay } from "node:timers/promises"

import { setupToken } from "./app.mjs"

const password = "a password for these checks"

/** Returns a function that signs people up at the app and calls it as them. */
export function callersOf(url) {
  function callAs(cookie) {
    return async function call(method, path, body) {
      const response = await fetch(url + "/api/v1/" + path, {
        method,
        headers: {
          ...(cookie && { cookie }),
          ...(body && { "content-type": "application/json" }),
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      })
      // The prompt doesn't forbid a rate limit, so wait for a short one.
      const wait = Number(response.headers.get("retry-after"))
      if (response.status === 429 && wait <= 60) {
        await delay(wait * 1000 + 100)
        return call(method, path, body)
      }
      const text = await response.text()
      const answer = { status: response.status, data: null, meta: null }
      try {
        return { ...answer, ...JSON.parse(text), headers: response.headers }
      } catch {
        return { ...answer, headers: response.headers }
      }
    }
  }
  const nobody = callAs()

  /**
   * Sends the same body several times, and returns each status. The last byte
   * of every request goes out together, so the app handles them at one moment.
   */
  async function postTogether(cookie, count, path, body) {
    const text = JSON.stringify(body)
    const requests = Array.from({ length: count }, () => {
      const request = open(url + "/api/v1/" + path, {
        method: "POST",
        agent: false,
        headers: {
          cookie,
          "content-type": "application/json",
          "content-length": Buffer.byteLength(text),
        },
      })
      request.write(text.slice(0, -1))
      return request
    })
    await delay(50)
    return Promise.all(
      requests.map(
        (request) =>
          new Promise((resolve, reject) => {
            request.once("error", reject).once("response", (response) => {
              response.resume()
              resolve(response.statusCode)
            })
            request.end(text.slice(-1))
          })
      )
    )
  }

  async function account(path, body) {
    const { status, data, headers } = await nobody("POST", path, {
      password,
      ...body,
    })
    if (status !== 200 && status !== 201)
      throw new Error(`POST ${path} answered ${status}`)
    const cookie = headers.getSetCookie()[0].split(";")[0]
    return {
      id: data.user.id,
      call: callAs(cookie),
      postTogether: (...request) => postTogether(cookie, ...request),
    }
  }

  return {
    nobody,
    admin: () =>
      account("auth/setup", { token: setupToken, email: "admin@example.com" }),
    person: (name) =>
      account("auth/sign-up", { email: `${name}@example.com`, name }),
    signIn: (name) => account("auth/sign-in", { email: `${name}@example.com` }),
  }
}

import assert from "node:assert/strict"

import { setupToken } from "./next-app.ts"

export const admin = {
  email: "ada@example.com",
  password: "correct horse battery staple",
}

/** What a page shows, without React's markers between texts. */
export async function readPage(url: string, headers?: Record<string, string>) {
  const response = await fetch(url, { headers })
  const html = await response.text()
  return {
    status: response.status,
    html,
    text: html.replaceAll("<!-- -->", ""),
  }
}

/** The Cookie header for the session a response starts, or undefined. */
export function sessionOf(response: Response) {
  const cookie = response.headers
    .getSetCookie()
    .find((value) => value.startsWith("__Host-def9_session="))
  return cookie?.split(";")[0]
}

export function postJson(
  url: string,
  body: unknown,
  headers?: Record<string, string>
) {
  return fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  })
}

export async function createAdmin(url: string) {
  const response = await postJson(`${url}/api/v1/auth/setup`, {
    token: setupToken,
    ...admin,
  })
  assert.equal(response.status, 200, await response.clone().text())
  const session = sessionOf(response)
  assert.ok(session)
  return session
}

/** Sends a page's form the way a browser without JavaScript does. */
export async function submitForm(
  page: string,
  fields: Record<string, string>,
  headers: Record<string, string> = {}
) {
  const { html } = await readPage(page, headers)
  const form = new FormData()
  for (const [input] of html.matchAll(/<input[^>]*type="hidden"[^>]*>/g)) {
    const name = /name="([^"]*)"/.exec(input)?.[1]
    if (name) form.set(name, /value="([^"]*)"/.exec(input)?.[1] ?? "")
  }
  for (const [name, value] of Object.entries(fields)) form.set(name, value)
  return fetch(page, {
    method: "POST",
    body: form,
    redirect: "manual",
    headers: { origin: new URL(page).origin, ...headers },
  })
}

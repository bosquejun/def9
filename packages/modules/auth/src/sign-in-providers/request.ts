import { z } from "zod"

import { SignInProviderError } from "./provider.ts"

/** Long enough for a slow answer, and short enough for someone who waits. */
const timeoutMs = 10_000

/** Asks a provider for JSON. The answer keeps its status, since some errors are expected. */
export async function askProvider(
  name: string,
  url: string,
  init: RequestInit
): Promise<{ status: number; body: unknown }> {
  let status: number
  let text: string
  try {
    const response = await fetch(url, {
      ...init,
      // A secret or token must never follow a redirect to another address.
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    })
    status = response.status
    text = await response.text()
  } catch (cause) {
    throw new SignInProviderError(
      "unavailable",
      `Sign-in can't reach ${name}`,
      { cause }
    )
  }
  try {
    return { status, body: JSON.parse(text) }
  } catch {
    throw unreadable(name, { status })
  }
}

/** An answer that isn't what the provider documents. */
export function unreadable(name: string, facts: Record<string, unknown>) {
  return new SignInProviderError(
    "unavailable",
    `Sign-in can't read what ${name} answered`,
    { facts }
  )
}

const refusalSchema = z.object({ error: z.string().min(1) })

/**
 * Turns a provider's no into an error that says what helps. Returns undefined
 * for any other answer.
 */
export function refusalOf(
  name: string,
  { status, body }: { status: number; body: unknown },
  /** The provider's words for what the person can do something about. */
  known: Record<string, SignInProviderError["reason"]>
) {
  const refusal = refusalSchema.safeParse(body)
  if (!refusal.success) return undefined
  const { error } = refusal.data
  const reason = Object.hasOwn(known, error) ? known[error] : undefined
  if (reason) {
    return new SignInProviderError(reason, `${name} answered ${error}`)
  }
  return new SignInProviderError(
    "unavailable",
    `${name} refused to sign someone in. Check the client ID, the client secret and the return address.`,
    {
      // Only its short name for the problem goes in the log. A longer text
      // could repeat the code or the secret it was sent.
      facts: { status, error: /^[A-Za-z_ ]{1,60}$/.test(error) ? error : null },
    }
  )
}

import { z } from "zod"

const loopback = /^(?:localhost|127\.0\.0\.1|\[::1\]|[a-z0-9.-]+\.localhost)$/

/** Whether an address is on the machine that opens it. */
export function isLoopback(url: URL) {
  return loopback.test(url.hostname)
}

/** Checks a parsed address. One that can't be parsed has its own message already. */
const address = (check: (url: URL) => boolean) => (value: string) =>
  !URL.canParse(value) || check(new URL(value))

/** An address people are sent to, so it has to be HTTPS outside development. */
export const webAddressSchema = z
  .url({
    protocol: /^https?$/,
    error: "Expected a full address, such as https://app.example.com/sign-in",
  })
  .refine(
    address((url) => url.protocol === "https:" || isLoopback(url)),
    "Use https://. Only localhost may use http://."
  )
  .refine(
    address(({ username, password, hash }) => !username && !password && !hash),
    "Leave out any user name, password or part after #."
  )

/** A service on this machine that stands in for a provider in tests. */
export const standInAddressSchema = z
  .url({ protocol: /^https?$/ })
  .refine(
    address(isLoopback),
    "A stand-in has to be on this machine, such as http://127.0.0.1:4000."
  )

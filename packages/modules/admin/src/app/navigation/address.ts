import { parseSearchWith, stringifySearchWith } from "@tanstack/react-router"

/**
 * Reads a value as the router does by default, but only when writing it gives
 * the same text. The router would otherwise change the page's address, where a
 * sign-in code of 20 digits is a number that loses its last ones.
 */
function parseExactly(text: string): unknown {
  const value: unknown = JSON.parse(text)
  // The router keeps the text when this throws.
  if (JSON.stringify(value) !== text) throw new Error("It would change")
  return value
}

export const parseSearch = parseSearchWith(parseExactly)
export const stringifySearch = stringifySearchWith(JSON.stringify, parseExactly)

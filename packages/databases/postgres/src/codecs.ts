import type { DatabaseCodecs } from "@def9/core/adapters"

const utcDateTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/

/** Stores the same numbers and text as SQLite, so a module works on both databases. */
export const postgresCodecs = {
  boolean: {
    type: "integer",
    encode: (value) => (value ? 1 : 0),
    decode: (value) => (value === 1 ? true : value === 0 ? false : value),
  },
  date: {
    type: "text",
    encode(value) {
      const text = value.toISOString()
      // Other years get a sign and six digits, which sort before the rest.
      if (!utcDateTime.test(text)) {
        throw new RangeError(`Expected a date in the years 0 to 9999: ${text}`)
      }
      return text
    },
    // Text without a time zone would depend on the server's, so it stays text.
    decode: (value) =>
      typeof value === "string" && utcDateTime.test(value)
        ? new Date(value)
        : value,
  },
  json: {
    type: "text",
    encode: (value) => JSON.stringify(value),
    decode: (value) => (typeof value === "string" ? JSON.parse(value) : value),
  },
} satisfies DatabaseCodecs

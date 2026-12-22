import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"

import { referenceAppearance } from "../dist/reference/index.js"
import { darkTokens, lightTokens } from "../dist/reference/tokens.js"

// Without comments, which name tokens in prose.
const globals = (
  await readFile(
    new URL("../../../ui/src/styles/globals.css", import.meta.url),
    "utf8"
  )
).replace(/\/\*[\s\S]*?\*\//g, "")

/** The declarations of one rule, with `var()` references followed. */
function tokensIn(selector: string) {
  const block = globals.split(`\n${selector} {\n`)[1]?.split("\n}")[0]
  assert.ok(block, `globals.css has no ${selector} rule`)
  const declared = new Map(
    Array.from(block.matchAll(/(--[\w-]+):\s*([^;]+);/g), (match) => [
      match[1],
      match[2],
    ])
  )
  const read = (name: string): string | undefined => {
    const value = declared.get(name)
    const reference = value?.match(/^var\((--[\w-]+)\)$/)?.[1]
    return reference ? read(reference) : value
  }
  return read
}

test("the API reference uses the design system's colors", () => {
  for (const [selector, tokens] of [
    [":root", lightTokens],
    [".dark", darkTokens],
  ] as const) {
    const read = tokensIn(selector)
    for (const [name, value] of Object.entries(tokens))
      assert.equal(value, read(name), `${selector} ${name}`)
  }
})

test("the API reference carries its own fonts and icon", async () => {
  const { customCss, favicon, withDefaultFonts } = await referenceAppearance()
  assert.equal(withDefaultFonts, false)
  assert.equal(customCss.match(/url\(data:font\/woff2;base64,/g)?.length, 3)
  assert.doesNotMatch(customCss, /url\(["']?https?:/)
  assert.match(favicon, /^data:image\/svg\+xml;base64,/)
})

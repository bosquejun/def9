import { readFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"

// Latin only. Other scripts fall back to the system font.
const fonts = [
  ["Geist Variable", "geist", "100 900"],
  ["Geist Mono Variable", "geist-mono", "100 900"],
  ["League Spartan Variable", "league-spartan", "100 900"],
] as const

/**
 * The Def9 fonts as data URLs, so the reference asks no other server for them
 * and needs no routes of its own.
 */
export async function fontFaces() {
  const faces = fonts.map(async ([family, name, weight]) => {
    const file = import.meta.resolve(
      `@fontsource-variable/${name}/files/${name}-latin-wght-normal.woff2`
    )
    const data = await readFile(fileURLToPath(file), "base64")
    return `@font-face { font-family: "${family}"; font-style: normal; font-display: swap; font-weight: ${weight}; src: url(data:font/woff2;base64,${data}) format("woff2"); }`
  })
  return (await Promise.all(faces)).join("\n")
}

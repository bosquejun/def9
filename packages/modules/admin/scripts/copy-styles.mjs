// TypeScript only emits the code, and the admin's bundler also needs its CSS.
import { copyFileSync, readFileSync, writeFileSync } from "node:fs"

copyFileSync("src/app/styles.css", "dist/app/styles.css")

// Inline the trusted drawing so it inherits the admin's theme tokens. Its
// animation must live in a separate stylesheet under the admin's CSP.
const artwork = readFileSync(
  new URL(import.meta.resolve("@def9/ui/module-illustration.svg")),
  "utf8"
)
const style = artwork.match(/<style>([\s\S]*?)<\/style>/)
if (!style) throw new Error("The module illustration is missing its styles")

writeFileSync("dist/app/access/blocks.svg", artwork.replace(style[0], ""))
// The standalone SVG measures its viewport. Inside the page the labels
// need to measure the illustration itself, not the entire window.
writeFileSync(
  "dist/app/access/blocks.css",
  style[1].replace(/@media (?=\((?:min|max)-width:)/g, "@container ")
)

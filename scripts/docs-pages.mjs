// Reads code from the documentation site, so checks run what readers copy.
import { readFileSync, readdirSync } from "node:fs"

const root = new URL("../apps/docs/content/docs/", import.meta.url)

/** Every page's file, by the page's address, such as `organizations/members`. */
const pages = new Map(
  readdirSync(root, { recursive: true })
    .filter((file) => file.endsWith(".mdx"))
    // A folder in parentheses is a section of the sidebar, not of the address.
    .map((file) => [
      file.replace(/(\/index)?\.mdx$/, "").replaceAll(/\([^/]+\)\//g, ""),
      new URL(file, root),
    ])
)

export const pageCount = pages.size

/** A page's fenced code blocks, with the file each one names in its title. */
export function codeBlocks(page) {
  const file = pages.get(page)
  if (!file) throw new Error(`The docs have no page at ${page}`)
  const text = readFileSync(file, "utf8")
  return Array.from(
    text.matchAll(/^```(\w+)(?: title="([^"]+)")?\n([^]*?)^```$/gm),
    ([, lang, file, code]) => ({ lang, file, code })
  )
}

/** The files a page tells the reader to write, by path. */
export function pageFiles(page) {
  return new Map(
    codeBlocks(page)
      .filter(({ file }) => file)
      .map(({ file, code }) => [file, code])
  )
}

/** The curl commands a page shows, in order, with the reader's own values. */
export function pageRequests(page, values) {
  return codeBlocks(page)
    .filter(({ lang, code }) => lang === "bash" && code.startsWith("curl "))
    .map(({ code }) =>
      Object.entries(values).reduce(
        (text, [name, value]) => text.replaceAll(name, value),
        code
      )
    )
}

/** Every npm and npx command on the site. */
export function pageCommands() {
  const commands = new Set()
  for (const page of pages.keys()) {
    for (const { lang, code } of codeBlocks(page)) {
      if (lang !== "bash") continue
      for (const line of code.split("\n")) {
        if (!/^np[mx] /.test(line)) continue
        commands.add(line)
      }
    }
  }
  return commands
}

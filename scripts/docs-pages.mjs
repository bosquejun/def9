// Reads code from the documentation site, so checks run what readers copy.
import { readFileSync, readdirSync } from "node:fs"
import { sep } from "node:path"

const root = new URL("../apps/docs/content/docs/", import.meta.url)

/** Every page's file, by the page's address, such as `organizations/members`. */
const pages = new Map(
  readdirSync(root, { recursive: true })
    .filter((file) => file.endsWith(".mdx"))
    .map((file) => file.replaceAll(sep, "/"))
    // A folder in parentheses is a section of the sidebar, not of the address.
    .map((file) => [
      file.replace(/(\/index)?\.mdx$/, "").replaceAll(/\([^/]+\)\//g, ""),
      new URL(file, root),
    ])
)

export const pageCount = pages.size

/**
 * A page's fenced code blocks, with the file each one names in its title. The
 * same step for different shells has a tab for each.
 */
export function codeBlocks(page) {
  const file = pages.get(page)
  if (!file) throw new Error(`The docs have no page at ${page}`)
  const text = readFileSync(file, "utf8")
  return Array.from(
    text.matchAll(
      /^```(\w+)(?: title="([^"]+)")?(?: tab="[^"]+")?\n([^]*?)^```$/gm
    ),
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

const clients = { bash: "curl ", powershell: "Invoke-RestMethod " }

/** The requests a page shows for a shell, in order, with the reader's own values. */
export function pageRequests(page, values, lang = "bash") {
  return codeBlocks(page)
    .filter((block) => block.lang === lang)
    .filter(({ code }) => code.startsWith(clients[lang]))
    .map(({ code }) =>
      Object.entries(values).reduce(
        (text, [name, value]) => text.replaceAll(name, value),
        code.trimEnd()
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

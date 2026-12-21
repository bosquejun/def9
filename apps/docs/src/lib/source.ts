import { Icon } from "@def9/ui/components/icon"
import { Book02Icon, LibraryIcon, PuzzleIcon } from "@hugeicons/core-free-icons"
import { llms, loader } from "fumadocs-core/source"
import { metaSchema, pageSchema } from "fumadocs-core/source/schema"
import { defineDocs } from "fumadocs-mdx/macro"
import { createElement } from "react"

import { moduleIcons } from "./modules.ts"
import { docsRoute } from "./shared.ts"

const docs = defineDocs({
  dir: "content/docs",
  docs: { schema: pageSchema },
  meta: { schema: metaSchema },
})

/** The icons a page or `meta.json` can name: one per section and module. */
const icons = {
  guide: Book02Icon,
  modules: PuzzleIcon,
  reference: LibraryIcon,
  ...moduleIcons,
}

export const source = loader(docs.toFumadocsSource(), {
  baseUrl: docsRoute,
  icon(name) {
    if (!name) return
    if (!(name in icons)) throw new Error(`No sidebar icon is named ${name}`)
    return createElement(Icon, { icon: icons[name as keyof typeof icons] })
  },
})

/** Where a page's Markdown is served, for its copy button and for agents. */
export const markdownUrl = (url: string) => `/llms.mdx${url}.md`

export const docsLlms = llms(source, {
  renderPage: async (page) =>
    `# ${page.data.title} (${page.url})\n\n${await page.data.getText("processed")}`,
  renderUrl: (item) =>
    /^\/.*\.(md|txt)$/.test(item.url) ? `/llms.mdx${item.url}` : item.url,
})

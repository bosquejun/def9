import { Icon } from "@def9/ui/components/icon"
import {
  Book02Icon,
  CommandLineIcon,
  LibraryIcon,
  Layout01Icon,
  PuzzleIcon,
  SourceCodeIcon,
} from "@hugeicons/core-free-icons"
import { createGetUrl, llms, loader } from "fumadocs-core/source"
import { metaSchema, pageSchema } from "fumadocs-core/source/schema"
import { defineDocs } from "fumadocs-mdx/macro"
import { createElement } from "react"
import { z } from "zod"

import { searchTitle, searchTitleLimit } from "./metadata.ts"
import { moduleIcons } from "./modules.ts"
import { directoryRoute, docsRoute, siteUrl } from "./shared.ts"

const docs = defineDocs({
  dir: "content/docs",
  docs: {
    schema: pageSchema.extend({
      title: z.string(),
      description: z.string(),
      /**
       * The page in search results, where nothing around it says it's about
       * Def9. Longer than this gets cut off there. Name what people look for,
       * and Def9 when they'd look for that. Otherwise it's added at the end.
       */
      seo: z.object({
        title: z
          .string()
          .refine((title) => searchTitle(title).length <= searchTitleLimit, {
            error: `With Def9 in it, at most ${searchTitleLimit} characters`,
          }),
        description: z.string().min(100).max(160),
      }),
    }),
  },
  meta: { schema: metaSchema },
})

/** The icons a page or `meta.json` can name: one per section and module. */
const icons = {
  guide: Book02Icon,
  modules: PuzzleIcon,
  client: SourceCodeIcon,
  ui: Layout01Icon,
  cli: CommandLineIcon,
  reference: LibraryIcon,
  ...moduleIcons,
}

/** The page in the docs folder that the site shows outside the docs. */
export const directorySlug = "catalog"

const docsUrl = createGetUrl(docsRoute)

export const source = loader(docs.toFumadocsSource(), {
  baseUrl: docsRoute,
  url: (slugs) =>
    slugs.join("/") === directorySlug ? directoryRoute : docsUrl(slugs),
  icon(name) {
    if (!name) return
    if (!(name in icons)) throw new Error(`No sidebar icon is named ${name}`)
    return createElement(Icon, { icon: icons[name as keyof typeof icons] })
  },
})

/** Where a page's Markdown is served, for its copy button and for agents. */
export const markdownUrl = (url: string) => `${url}.md`

/** Where it was until December 2026. Links to it still work. */
export const oldMarkdownUrl = (url: string) => `/llms.mdx${url}.md`

export const docsLlms = llms(source, {
  // Every section's address is /docs, so they would all get the same file.
  section: () => false,
  renderPage: async (page) =>
    [
      `# ${page.data.title}`,
      `> ${page.data.seo.description}`,
      `Source: ${new URL(page.url, siteUrl).href}`,
      await page.data.getText("processed"),
    ].join("\n\n"),
})

/** One page's Markdown, which first says where to find the others. */
export async function pageMarkdown(page: (typeof source)["$inferPage"]) {
  const index = new URL("/llms.txt", siteUrl).href
  return `[List of all pages](${index})\n\n${await docsLlms.page(page)}`
}

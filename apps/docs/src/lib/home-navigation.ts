import { Icon } from "@def9/ui/components/icon"
import { GridViewIcon, Wrench01Icon } from "@hugeicons/core-free-icons"
import { getLayoutTabs } from "fumadocs-ui/layouts/shared"
import { createElement, type ReactNode } from "react"

import { isModuleId } from "@/lib/modules"
import { directoryRoute } from "@/lib/shared"
import { source } from "@/lib/source"

// Three short menus and two links. The sidebar and search hold every other page,
// and the sidebar owns each section's order, name and icon.
const shortcuts: Record<string, Record<string, string[]>> = {
  "": {
    "Get started": [
      "install",
      "existing-project",
      "waitlist",
      "compare-saas-boilerplates",
    ],
    "Build your app": [
      "contracts",
      "authentication",
      "jobs-and-events",
      "deploy",
    ],
  },
  catalog: {
    "Available modules": ["auth", "organizations", "billing", "admin"],
    "Extend your app": ["cli/add", "modules", "admin/screens"],
  },
  client: {
    "Client SDK": ["client/installation", "client/queries", "client/react"],
  },
  ui: { "Admin UI": ["ui/foundations", "ui/task-editor", "ui/admin-kit"] },
  cli: { CLI: ["cli/installation", "cli/develop", "cli/migrate"] },
  reference: {},
}

/** Sections that share the Tools menu. */
const tools = ["client", "ui", "cli"]

// The one page in the CLI's list that isn't a command.
const cliGuide = "cli/installation"

// Disambiguate similar titles and commands away from their own sidebar.
const labels: Record<string, string> = {
  client: "Client SDK overview",
  cli: "CLI overview",
  reference: "API reference",
  "compare-saas-boilerplates": "Def9 vs. a SaaS boilerplate",
  modules: "Define a module",
  "cli/add": "Install a module",
  configuration: "App configuration",
  deploy: "Deployment",
}

function pageLink(path: string, commands = false) {
  const page = source.getPage(path ? path.split("/") : [])
  if (!page) throw new Error(`Missing landing page shortcut: ${path}`)
  const command = commands && path !== cliGuide
  return {
    url: page.url,
    title: command
      ? `def9 ${page.data.title}`
      : (labels[path] ?? page.data.title),
    command,
    module: isModuleId(path) ? path : undefined,
  }
}

function homeSections() {
  return getLayoutTabs(source.getPageTree(), {
    transform: (tab) => tab,
  }).map(({ title, icon, url, description }) => {
    const slugs = source.getPageByHref(url)?.page.slugs ?? []
    const path = slugs.join("/")
    const groups = shortcuts[path]
    if (!groups) throw new Error(`Missing landing page menu for ${url}`)
    return {
      title,
      icon,
      description,
      path,
      overview: pageLink(path),
      slugs,
      groups: Object.entries(groups).map(([name, paths]) => ({
        name,
        links: paths.map((slug) => pageLink(slug, path === "cli")),
      })),
    }
  })
}

export type HomeSection = ReturnType<typeof homeSections>[number]

export type HomeMenu = {
  title: string
  icon: ReactNode
  /** One section fills its menu. Several each get a column. */
  sections: HomeSection[]
}

/** A page that the header leads to without a menu. */
export type HomeLink = { title: ReactNode; icon: ReactNode; url: string }

/** The header's menus, then its links: one to browse and one to look things up. */
export function homeNavigation() {
  const menus: HomeMenu[] = []
  let shared: HomeMenu | undefined
  let reference: HomeLink | undefined
  for (const section of homeSections()) {
    const { path, title, icon, overview } = section
    if (path === "reference") reference = { title, icon, url: overview.url }
    else if (!tools.includes(path))
      menus.push({ title: String(title), icon, sections: [section] })
    else if (shared) shared.sections.push(section)
    else {
      shared = {
        title: "Tools",
        icon: createElement(Icon, { icon: Wrench01Icon }),
        sections: [section],
      }
      menus.push(shared)
    }
  }
  if (!reference) throw new Error("Missing the reference section")
  const directory: HomeLink = {
    title: "Directory",
    icon: createElement(Icon, { icon: GridViewIcon }),
    url: directoryRoute,
  }
  return { menus, links: [directory, reference] }
}

import { Icon } from "@def9/ui/components/icon"
import { Wrench01Icon } from "@hugeicons/core-free-icons"
import { getLayoutTabs } from "fumadocs-ui/layouts/shared"
import { createElement, type ReactNode } from "react"

import { isModuleId } from "@/lib/modules"
import { docsRoute } from "@/lib/shared"
import { source } from "@/lib/source"

// Three short menus and a link. The sidebar and search hold every other page,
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
  catalog: "Module catalog",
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
    const path = url.slice(docsRoute.length + 1)
    const groups = shortcuts[path]
    if (!groups) throw new Error(`Missing landing page menu for ${url}`)
    return {
      title,
      icon,
      description,
      path,
      overview: pageLink(path),
      slugs: path ? path.split("/") : [],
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

/** The header's menus. The reference is a plain link, for people looking up. */
export function homeNavigation() {
  const menus: HomeMenu[] = []
  let shared: HomeMenu | undefined
  let reference: HomeSection | undefined
  for (const section of homeSections()) {
    const { path, title, icon } = section
    if (path === "reference") reference = section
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
  return { menus, reference }
}

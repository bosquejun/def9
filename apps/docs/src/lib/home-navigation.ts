import { getLayoutTabs } from "fumadocs-ui/layouts/shared"

import { isModuleId } from "@/lib/modules"
import { docsRoute } from "@/lib/shared"
import { source } from "@/lib/source"

// Choose shortcuts by task. The sidebar owns section order, titles and icons.
const shortcuts: Record<string, Record<string, string[]>> = {
  "": {
    "Get started": [
      "install",
      "existing-project",
      "project-structure",
      "waitlist",
    ],
    Fundamentals: ["architecture", "contracts", "models", "handlers"],
    "Run your app": [
      "authentication",
      "permissions",
      "jobs-and-events",
      "deploy",
    ],
  },
  catalog: {
    "Available modules": ["auth", "organizations", "admin"],
    "Teams and data": [
      "organizations/members",
      "organizations/tenants",
      "organizations/adopt",
    ],
    "Extend your app": ["cli/add", "modules", "admin/screens", "waitlist"],
  },
  client: {
    "Get started": [
      "client/installation",
      "client/configuration",
      "client/sessions",
      "client/api-keys",
    ],
    "Working with data": [
      "client/queries",
      "client/mutations",
      "client/pagination",
      "client/error-handling",
    ],
    Integrations: [
      "client/tanstack-query",
      "client/react",
      "client/vue",
      "client/server-side",
    ],
  },
  cli: {
    Project: ["cli/installation", "cli/create", "cli/init", "cli/add"],
    Development: ["cli/develop", "cli/check", "cli/describe", "cli/build"],
    Database: ["cli/migrate", "cli/migrate-new", "cli/migrate-status"],
  },
  reference: {
    "Package exports": ["core-api", "server-api", "migration-api", "adapters"],
    Configuration: ["configuration", "environment", "cli/environment"],
    HTTP: ["http", "errors", "openapi"],
  },
}

// Disambiguate similar titles and commands away from their own sidebar.
const labels: Record<string, string> = {
  catalog: "Module catalog",
  client: "Client SDK overview",
  cli: "CLI overview",
  reference: "API reference",
  modules: "Define a module",
  "cli/add": "Install a module",
  "cli/environment": "CLI environment variables",
  configuration: "App configuration",
  http: "Requests and responses",
  errors: "Error handling",
  deploy: "Deployment and backups",
}

function pageLink(path: string, commands = false) {
  const page = source.getPage(path ? path.split("/") : [])
  if (!page) throw new Error(`Missing landing page shortcut: ${path}`)
  const command = commands && path !== "cli/installation"
  return {
    url: page.url,
    title: command
      ? `def9 ${page.data.title}`
      : (labels[path] ?? page.data.title),
    command,
    module: isModuleId(path) ? path : undefined,
  }
}

export function homeSections() {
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

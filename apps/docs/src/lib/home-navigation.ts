import { getLayoutTabs } from "fumadocs-ui/layouts/shared"

import { isModuleId } from "@/lib/modules"
import { docsRoute } from "@/lib/shared"
import { source } from "@/lib/source"

// Plain guides alongside the executable commands in the CLI menu.
const cliGuides = [
  "cli/installation",
  "cli/tui",
  "cli/environment",
  "cli/appearance",
]

// Choose shortcuts by task. The sidebar owns section order, titles and icons.
const shortcuts: Record<string, Record<string, string[]>> = {
  "": {
    "Get started": [
      "install",
      "existing-project",
      "project-structure",
      "waitlist",
      "compare-saas-boilerplates",
      "compare-better-auth",
      "compare-wasp",
    ],
    Fundamentals: ["architecture", "contracts", "models", "handlers", "events"],
    "Run your app": [
      "authentication",
      "permissions",
      "rate-limiting",
      "jobs-and-events",
      "deploy",
    ],
  },
  catalog: {
    "Available modules": ["auth", "organizations", "billing", "admin"],
    "Teams and billing": [
      "organizations/members",
      "organizations/tenants",
      "organizations/adopt",
      "billing/plans",
      "billing/stripe",
      "billing/billing-page",
    ],
    "Extend your app": [
      "cli/add",
      "modules",
      "admin/screens",
      "admin-panel",
      "waitlist",
      "multi-tenant-api",
    ],
  },
  client: {
    "Get started": [
      "client/installation",
      "client/configuration",
      "client/sessions",
      "client/api-keys",
      "client/organizations",
    ],
    "Working with data": [
      "client/queries",
      "client/mutations",
      "client/pagination",
      "client/error-handling",
      "client/cancellation",
    ],
    Integrations: [
      "client/tanstack-query",
      "client/react",
      "client/vue",
      "client/server-side",
      "client/custom-fetch",
    ],
  },
  ui: {
    "Start here": [
      "ui/foundations",
      "ui/admin-kit",
      "ui/task-editor",
      "ui/registry",
      "ui/icon",
      "ui/brand",
      "ui/logo-mark",
      "ui/wordmark",
      "ui/block",
    ],
    "Build a form": [
      "ui/actions",
      "ui/dropdown-menu",
      "ui/inputs",
      "ui/labelled-input",
      "ui/textarea",
      "ui/label",
      "ui/field",
      "ui/choices",
      "ui/radio-group",
      "ui/switch",
      "ui/priority",
    ],
    "Feedback and overlays": [
      "ui/status",
      "ui/form-message",
      "ui/toast",
      "ui/loading",
      "ui/skeleton",
      "ui/empty-state",
      "ui/tooltip",
      "ui/dialogs",
      "ui/sheet",
    ],
    "Data and navigation": [
      "ui/identity",
      "ui/badge",
      "ui/table",
      "ui/records",
      "ui/navigation",
      "ui/tabs",
      "ui/sidebar",
      "ui/separator",
    ],
  },
  cli: {
    "Get started": [...cliGuides, "cli/upgrade"],
    Project: ["cli/create", "cli/init", "cli/add", "cli/develop", "cli/build"],
    "Checks and migrations": [
      "cli/check",
      "cli/describe",
      "cli/migrate",
      "cli/migrate-new",
      "cli/migrate-status",
    ],
  },
  reference: {
    "Packages and APIs": [
      "packages",
      "core-api",
      "server-api",
      "migration-api",
      "adapters",
    ],
    Resources: [
      "configuration",
      "environment",
      "sqlite",
      "postgres",
      "backup",
      "roadmap",
    ],
    HTTP: ["fastify", "rest", "http", "errors", "openapi"],
  },
}

// Disambiguate similar titles and commands away from their own sidebar.
const labels: Record<string, string> = {
  catalog: "Module catalog",
  client: "Client SDK overview",
  cli: "CLI overview",
  reference: "API reference",
  "compare-saas-boilerplates": "Def9 vs. a SaaS boilerplate",
  "compare-better-auth": "Def9 vs. Better Auth",
  "compare-wasp": "Def9 vs. Wasp",
  modules: "Define a module",
  "cli/add": "Install a module",
  "cli/environment": "CLI environment variables",
  configuration: "App configuration",
  http: "Requests and responses",
  errors: "Error handling",
  deploy: "Deployment",
}

function pageLink(path: string, commands = false) {
  const page = source.getPage(path ? path.split("/") : [])
  if (!page) throw new Error(`Missing landing page shortcut: ${path}`)
  const command = commands && !cliGuides.includes(path)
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

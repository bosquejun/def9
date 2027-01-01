"use client"

import { art } from "./section-art.mjs"
import "./section-motion.css"

// Only built-in artwork is rendered. Route values select a predefined scene.
const scenes = new Map<string, [string, string]>([
  ["architecture", ["(guide)", "architecture"]],
  ["authentication", ["(guide)", "authentication"]],
  ["caching", ["(guide)", "caching"]],
  ["frontend", ["(guide)", "frontend"]],
  ["rate-limiting", ["(guide)", "rate-limiting"]],
  ["events", ["(guide)", "events"]],
  ["uploads", ["(guide)", "uploads"]],
  ["fastify", ["(guide)", "fastify"]],
  ["sqlite", ["(guide)", "sqlite"]],
  ["postgres", ["(guide)", "postgres"]],
  ["rest", ["(guide)", "rest"]],
  ["openapi", ["(guide)", "openapi"]],
  ["backup", ["(guide)", "backup"]],
  ["catalog", ["(modules)", "catalog"]],
  ["client/installation", ["client", "installation"]],
  ["client/configuration", ["client", "configuration"]],
  ["client/queries", ["client", "queries"]],
  ["client/mutations", ["client", "mutations"]],
  ["client/pagination", ["client", "pagination"]],
  ["client/error-handling", ["client", "error-handling"]],
  ["client/sessions", ["client", "sessions"]],
  ["client/api-keys", ["client", "api-keys"]],
  ["client/organizations", ["client", "organizations"]],
  ["client/tanstack-query", ["client", "tanstack-query"]],
  ["client/react", ["client", "react"]],
  ["client/vue", ["client", "vue"]],
  ["client/custom-fetch", ["client", "custom-fetch"]],
  ["client/server-side", ["client", "server-side"]],
  ["client/cancellation", ["client", "cancellation"]],
  ["cli/installation", ["cli", "installation"]],
  ["cli/tui", ["cli", "tui"]],
  ["cli/create", ["cli", "create"]],
  ["cli/init", ["cli", "init"]],
  ["cli/add", ["cli", "add"]],
  ["cli/upgrade", ["cli", "upgrade"]],
  ["cli/develop", ["cli", "develop"]],
  ["cli/check", ["cli", "check"]],
  ["cli/describe", ["cli", "describe"]],
  ["cli/build", ["cli", "build"]],
  ["cli/migrate", ["cli", "migrate"]],
  ["cli/migrate-new", ["cli", "migrate-new"]],
  ["cli/migrate-status", ["cli", "migrate-status"]],
  ["cli/environment", ["cli", "environment"]],
  ["cli/appearance", ["cli", "appearance"]],
  ["cli/telemetry", ["cli", "telemetry"]],
  ["reference", ["(reference)", "reference"]],
  ["packages", ["(reference)", "packages"]],
  ["core-api", ["(reference)", "core-api"]],
  ["server-api", ["(reference)", "server-api"]],
  ["migration-api", ["(reference)", "migration-api"]],
  ["adapters", ["(reference)", "adapters"]],
  ["configuration", ["(reference)", "configuration"]],
  ["errors", ["(reference)", "errors"]],
  ["telemetry", ["(reference)", "telemetry"]],
])

export function SectionFigure({ slug }: { slug: string }) {
  const scene = scenes.get(slug)
  if (!scene) return null

  const svg = art(...scene)
  const contents = svg.slice(svg.indexOf(">") + 1, svg.lastIndexOf("</svg>"))
  return (
    <svg
      aria-hidden="true"
      data-def9-art=""
      data-slot="header-drawing"
      viewBox="0 0 250 176"
      className="h-auto w-24 shrink-0 overflow-visible sm:w-40"
      fill="none"
      onPointerEnter={(event) => {
        const animations = event.currentTarget.getAnimations({ subtree: true })
        if (animations.every((item) => item.playState === "finished")) {
          for (const item of animations) {
            item.currentTime = 0
            item.play()
          }
        }
      }}
      dangerouslySetInnerHTML={{ __html: contents }}
    />
  )
}

import type { ComponentType } from "react"

import { isModuleId } from "@/lib/modules"

import {
  App,
  Contract,
  ExistingProject,
  Install,
  LockIn,
  ModuleBlock,
  OwnModule,
  Planned,
} from "./modules.tsx"
import {
  Access,
  Client,
  Database,
  Exchange,
  Files,
  Handler,
  Queue,
  Server,
  Settings,
  Terminal,
} from "./objects.tsx"

/** What each page is about, by its address. */
const drawings: Record<string, ComponentType> = {
  "": App,
  install: Install,
  "existing-project": ExistingProject,
  "project-structure": Files,
  waitlist: OwnModule,
  modules: LockIn,
  contracts: Contract,
  models: Database,
  handlers: Handler,
  permissions: Access,
  "jobs-and-events": Queue,
  client: Client,
  deploy: Server,
  cli: Terminal,
  environment: Settings,
  http: Exchange,
  roadmap: Planned,
}

/** The drawing beside a page's title. A module's pages all show its block. */
export function HeaderDrawing({ slugs: [page = ""] }: { slugs: string[] }) {
  if (isModuleId(page)) return <ModuleBlock id={page} />
  const Drawing = drawings[page]
  return Drawing ? <Drawing /> : null
}

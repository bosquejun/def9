import { UiFigure } from "./ui.tsx"
import { SectionFigure } from "./section-figure.tsx"
import type { ComponentType } from "react"

import {
  Admin,
  AdminPanel,
  Adopt,
  Auth,
  Billing,
  BillingPage,
  ConnectStripe,
  Members,
  Organizations,
  PlanLimits,
  Plans,
  ProviderSignIn,
  Screens,
  Tenants,
} from "./module-pages.tsx"
import {
  App,
  Contract,
  CopyOrModule,
  ExistingProject,
  Extension,
  Install,
  JoinOrganizations,
  LibraryOrModules,
  LockIn,
  OwnModule,
  Planned,
  WholeAppOrServer,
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
import { OtherServices, TokenSignIn } from "./token-pages.tsx"

/** What each page is about, by its address. */
const drawings: Record<string, ComponentType> = {
  "": App,
  install: Install,
  "existing-project": ExistingProject,
  "project-structure": Files,
  waitlist: OwnModule,
  "compare-saas-boilerplates": CopyOrModule,
  "compare-better-auth": LibraryOrModules,
  "compare-wasp": WholeAppOrServer,
  "multi-tenant-api": JoinOrganizations,
  "admin-panel": AdminPanel,
  modules: LockIn,
  contracts: Contract,
  models: Database,
  handlers: Handler,
  extensions: Extension,
  permissions: Access,
  "jobs-and-events": Queue,
  client: Client,
  deploy: Server,
  auth: Auth,
  "auth/google-and-github": ProviderSignIn,
  "auth/clerk": TokenSignIn,
  "auth/other-services": OtherServices,
  admin: Admin,
  "admin/screens": Screens,
  organizations: Organizations,
  "organizations/adopt": Adopt,
  "organizations/members": Members,
  "organizations/tenants": Tenants,
  billing: Billing,
  "billing/billing-page": BillingPage,
  "billing/plans": Plans,
  "billing/stripe": ConnectStripe,
  "plan-limits": PlanLimits,
  cli: Terminal,
  environment: Settings,
  http: Exchange,
  roadmap: Planned,
}

/** Nested pages keep their module's block and illustrate their own topic. */
export function HeaderDrawing({ slugs }: { slugs: string[] }) {
  if (slugs[0] === "ui") return <UiFigure page={slugs[1]} />
  const path = slugs.join("/")
  const Drawing = drawings[path]
  return Drawing ? (
    <Drawing key={path} />
  ) : (
    <SectionFigure key={path} slug={path} />
  )
}

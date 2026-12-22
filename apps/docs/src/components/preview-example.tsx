"use client"

import type { ComponentType } from "react"

import type { PreviewName } from "@/lib/previews"

import Resources from "@def9/registry/templates/resources"
import Users from "@def9/registry/templates/users"
import Settings from "@def9/registry/templates/settings"
import Actions from "./ui-examples/actions.tsx"
import Inputs from "./ui-examples/inputs.tsx"
import Choices from "./ui-examples/choices.tsx"
import Priority from "./ui-examples/priority.tsx"
import Records from "./ui-examples/records.tsx"
import Status from "./ui-examples/status.tsx"
import Identity from "./ui-examples/identity.tsx"
import Loading from "./ui-examples/loading.tsx"
import Dialogs from "./ui-examples/dialogs.tsx"
import Navigation from "./ui-examples/navigation.tsx"
import Sidebar from "./ui-examples/sidebar.tsx"
import Brand from "./ui-examples/brand.tsx"

const examples: Record<PreviewName, ComponentType> = {
  resources: Resources,
  users: Users,
  settings: Settings,
  actions: Actions,
  inputs: Inputs,
  choices: Choices,
  priority: Priority,
  records: Records,
  status: Status,
  identity: Identity,
  loading: Loading,
  dialogs: Dialogs,
  navigation: Navigation,
  sidebar: Sidebar,
  brand: Brand,
}

/** One example on its own, for the page a preview's frame loads. */
export function PreviewExample({ name }: { name: PreviewName }) {
  const Example = examples[name]
  return <Example />
}

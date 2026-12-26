"use client"

import type { ComponentType } from "react"

import type { PreviewName } from "@/lib/previews"

import Resources from "@def9/registry/templates/resources"
import Users from "@def9/registry/templates/users"
import Settings from "@def9/registry/templates/settings"
import ButtonDemo from "./ui-examples/actions.tsx"
import DropdownMenuDemo from "./ui-examples/dropdown-menu.tsx"
import InputDemo from "./ui-examples/inputs.tsx"
import LabelledInputDemo from "./ui-examples/labelled-input.tsx"
import TextareaDemo from "./ui-examples/textarea.tsx"
import LabelDemo from "./ui-examples/label.tsx"
import FieldDemo from "./ui-examples/field.tsx"
import CheckboxDemo from "./ui-examples/choices.tsx"
import RadioGroupDemo from "./ui-examples/radio-group.tsx"
import SwitchDemo from "./ui-examples/switch.tsx"
import SelectDemo from "./ui-examples/priority.tsx"
import AvatarDemo from "./ui-examples/identity.tsx"
import BadgeDemo from "./ui-examples/badge.tsx"
import TableDemo from "./ui-examples/table.tsx"
import DataTableDemo from "./ui-examples/records.tsx"
import AlertDemo from "./ui-examples/status.tsx"
import FormMessageDemo from "./ui-examples/form-message.tsx"
import ToastDemo from "./ui-examples/toast.tsx"
import LoaderDemo from "./ui-examples/loading.tsx"
import SkeletonDemo from "./ui-examples/skeleton.tsx"
import EmptyStateDemo from "./ui-examples/empty-state.tsx"
import TooltipDemo from "./ui-examples/tooltip.tsx"
import AlertDialogDemo from "./ui-examples/dialogs.tsx"
import SheetDemo from "./ui-examples/sheet.tsx"
import BreadcrumbDemo from "./ui-examples/navigation.tsx"
import TabsDemo from "./ui-examples/tabs.tsx"
import StepGuideDemo from "./ui-examples/step-guide.tsx"
import SidebarDemo from "./ui-examples/sidebar.tsx"
import SeparatorDemo from "./ui-examples/separator.tsx"
import IconDemo from "./ui-examples/icon.tsx"
import ProviderMarkDemo from "./ui-examples/provider-mark.tsx"
import LogoDemo from "./ui-examples/brand.tsx"
import LogomarkDemo from "./ui-examples/logo-mark.tsx"
import LogowordmarkDemo from "./ui-examples/wordmark.tsx"
import BlockDemo from "./ui-examples/block.tsx"
const examples: Record<PreviewName, ComponentType> = {
  resources: Resources,
  users: Users,
  settings: Settings,
  actions: ButtonDemo,
  "dropdown-menu": DropdownMenuDemo,
  inputs: InputDemo,
  "labelled-input": LabelledInputDemo,
  textarea: TextareaDemo,
  label: LabelDemo,
  field: FieldDemo,
  choices: CheckboxDemo,
  "radio-group": RadioGroupDemo,
  switch: SwitchDemo,
  priority: SelectDemo,
  identity: AvatarDemo,
  badge: BadgeDemo,
  table: TableDemo,
  records: DataTableDemo,
  status: AlertDemo,
  "form-message": FormMessageDemo,
  toast: ToastDemo,
  loading: LoaderDemo,
  skeleton: SkeletonDemo,
  "empty-state": EmptyStateDemo,
  tooltip: TooltipDemo,
  dialogs: AlertDialogDemo,
  sheet: SheetDemo,
  navigation: BreadcrumbDemo,
  tabs: TabsDemo,
  "step-guide": StepGuideDemo,
  sidebar: SidebarDemo,
  separator: SeparatorDemo,
  icon: IconDemo,
  "provider-mark": ProviderMarkDemo,
  brand: LogoDemo,
  "logo-mark": LogomarkDemo,
  wordmark: LogowordmarkDemo,
  block: BlockDemo,
}

/** One example on its own, for the page a preview's frame loads. */
export function PreviewExample({ name }: { name: PreviewName }) {
  const Example = examples[name]
  return <Example />
}

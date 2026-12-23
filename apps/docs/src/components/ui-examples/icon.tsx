"use client"

import { Icon } from "@def9/ui/components/icon"
import {
  CheckListIcon,
  Folder01Icon,
  Settings02Icon,
  UserGroupIcon,
} from "@hugeicons/core-free-icons"

export default function Example() {
  return (
    <div className="flex items-center justify-center gap-space-large">
      <Icon icon={Folder01Icon} className="size-6" />
      <Icon icon={CheckListIcon} className="size-6 text-blueprint-hover" />
      <Icon icon={UserGroupIcon} className="size-6" />
      <Icon icon={Settings02Icon} className="size-6" />
    </div>
  )
}

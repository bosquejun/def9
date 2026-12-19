import { useTenant } from "@def9/admin-kit"
import type { WidgetSlot } from "@def9/admin-kit/host"

import { ModuleView } from "./module-view.tsx"
import { runsInTenant } from "../navigation/navigation.ts"
import { useShell } from "../shell/context.ts"

/**
 * The widgets that modules put in a slot, in the order modules are installed.
 * A module whose operations all run in a tenant has nothing to show until one
 * is open.
 */
export function useWidgets(slot: WidgetSlot) {
  const { modules } = useShell()
  const tenant = useTenant()
  return Object.entries(modules).flatMap(([id, module]) =>
    (tenant.id === null && runsInTenant(module) ? [] : module.widgets)
      .map(({ slot, component }, index) => ({
        id,
        slot,
        key: `${id}-${index}`,
        Widget: component,
      }))
      .filter((widget) => widget.slot === slot)
  )
}

/**
 * A top bar slot. Each widget loads on its own and, if it fails, drops out
 * rather than breaking the bar.
 */
export function TopBarWidgets({
  slot,
  className,
}: {
  slot: Extract<WidgetSlot, `topbar.${string}`>
  className?: string
}) {
  const widgets = useWidgets(slot)
  if (!widgets.length) return null
  return (
    <div
      data-slot={slot}
      className={`flex shrink-0 items-center gap-space-xsmall ${className ?? ""}`}
    >
      {widgets.map(({ id, key, Widget }) => (
        <ModuleView key={key} id={id} part="inline" fallback={null}>
          <Widget />
        </ModuleView>
      ))}
    </div>
  )
}

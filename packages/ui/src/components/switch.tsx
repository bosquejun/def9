"use client"

import { Switch as SwitchPrimitive } from "@base-ui/react/switch"
import { choiceSurface } from "@def9/ui/lib/control"
import { cn } from "@def9/ui/lib/utils"

function Switch({
  className,
  size = "default",
  ...props
}: SwitchPrimitive.Root.Props & {
  size?: "sm" | "default"
}) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      className={cn(
        choiceSurface,
        "group/switch inline-flex items-center rounded-full data-[size=default]:h-5 data-[size=default]:w-9 data-[size=sm]:h-4 data-[size=sm]:w-7 data-unchecked:bg-input",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className={cn(
          "pointer-events-none block shrink-0 translate-x-[2px] rounded-full bg-secondary-foreground transition-[translate,scale,background-color] duration-150 ease-out motion-reduce:transition-none rtl:-translate-x-[2px] data-checked:bg-blueprint-foreground",
          "origin-left motion-safe:group-active/switch:scale-x-110 rtl:origin-right data-checked:origin-right rtl:data-checked:origin-left",
          // Leave 2px inside the border at either end of the track.
          size === "sm"
            ? "h-2.5 w-3.5 data-checked:translate-x-[10px] rtl:data-checked:-translate-x-[10px]"
            : "h-3.5 w-5 data-checked:translate-x-[12px] rtl:data-checked:-translate-x-[12px]"
        )}
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }

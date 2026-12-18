"use client"

import { Switch as SwitchPrimitive } from "@base-ui/react/switch"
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
        "peer group/switch relative inline-flex shrink-0 items-center rounded-full border border-input-outline transition-all outline-none group-has-[:focus-visible]/field-label:ring-0 after:absolute after:-inset-x-space-medium after:-inset-y-space-small focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/60 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20 data-[size=default]:h-5 data-[size=default]:w-9 data-[size=sm]:h-4 data-[size=sm]:w-7 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 data-checked:border-blueprint-solid data-checked:bg-blueprint-solid data-unchecked:bg-input data-disabled:cursor-not-allowed data-disabled:opacity-50",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block translate-x-px rounded-full bg-muted-foreground transition-transform group-data-[size=default]/switch:size-3.5 group-data-[size=sm]/switch:size-3 motion-reduce:transition-none rtl:-translate-x-px data-checked:bg-blueprint-foreground group-data-[size=default]/switch:data-checked:translate-x-[19px] group-data-[size=sm]/switch:data-checked:translate-x-[13px] rtl:group-data-[size=default]/switch:data-checked:-translate-x-[19px] rtl:group-data-[size=sm]/switch:data-checked:-translate-x-[13px]"
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }

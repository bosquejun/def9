import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox"
import { choiceSurface } from "@def9/ui/lib/control"
import { cn } from "@def9/ui/lib/utils"
import { MinusSignIcon, Tick02Icon } from "@hugeicons/core-free-icons"
import { Icon } from "@def9/ui/components/icon"

function Checkbox({ className, ...props }: CheckboxPrimitive.Root.Props) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        choiceSurface,
        "flex size-4 items-center justify-center rounded-[4px] group-has-disabled/field:opacity-50 data-indeterminate:border-blueprint-solid data-indeterminate:bg-blueprint-solid data-indeterminate:text-blueprint-foreground dark:data-unchecked:not-data-indeterminate:bg-input/30",
        className
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="group/indicator grid place-content-center text-current transition-none [&>svg]:size-3.5"
      >
        <Icon
          icon={Tick02Icon}
          className="group-data-indeterminate/indicator:hidden"
        />
        <Icon
          icon={MinusSignIcon}
          className="hidden group-data-indeterminate/indicator:block"
        />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}

export { Checkbox }

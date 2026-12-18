import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox"
import { cn } from "@def9/ui/lib/utils"
import { MinusSignIcon, Tick02Icon } from "@hugeicons/core-free-icons"
import { Icon } from "@def9/ui/components/icon"

function Checkbox({ className, ...props }: CheckboxPrimitive.Root.Props) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        "peer relative flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-input-outline transition-shadow outline-none group-has-disabled/field:opacity-50 group-has-[:focus-visible]/field-label:ring-0 after:absolute after:-inset-x-space-medium after:-inset-y-space-small focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 data-disabled:cursor-not-allowed data-disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20 dark:data-unchecked:not-data-indeterminate:bg-input/30 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 group-has-[:focus-visible]/field-label:data-unchecked:not-data-indeterminate:border-input-outline",
        "data-indeterminate:border-blueprint-solid data-indeterminate:bg-blueprint-solid data-indeterminate:text-blueprint-foreground group-has-[:focus-visible]/field-label:data-indeterminate:border-blueprint-solid data-checked:border-blueprint-solid data-checked:bg-blueprint-solid data-checked:text-blueprint-foreground group-has-[:focus-visible]/field-label:data-checked:border-blueprint-solid",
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

import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@def9/ui/lib/utils"

const styles = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-sm border border-transparent bg-clip-padding text-[0.8125rem] font-medium whitespace-nowrap transition-[background-color,color,border-color,translate,box-shadow] duration-100 outline-none select-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring active:not-aria-[haspopup]:translate-y-px aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-xs inset-shadow-[0_1px_0_color-mix(in_srgb,var(--primary-foreground)_20%,transparent)] hover:bg-primary-hover focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:bg-primary-pressed active:inset-shadow-none",
        inverse:
          "bg-primary-foreground text-primary hover:bg-primary-foreground/90 hover:text-primary-hover focus-visible:border-transparent focus-visible:ring-primary-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-primary active:bg-primary-foreground/80 active:text-primary-pressed",
        outline:
          "border-input bg-card shadow-xs hover:border-input-outline hover:bg-input/50 hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:bg-input/30",
        secondary:
          "border-border bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)] aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
        ghost:
          "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50",
        destructive:
          "border-error/20 bg-error/5 text-error hover:border-error/40 hover:bg-error/10 focus-visible:border-error focus-visible:ring-error",
        link: "text-blueprint-hover underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-8 gap-1.5 px-3 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 pointer-coarse:h-11 [&_svg:not([class*='size-'])]:size-4",
        xs: "h-6 gap-1 rounded-sm px-2 text-[0.625rem] has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 pointer-coarse:h-9 [&_svg:not([class*='size-'])]:size-2.5",
        sm: "h-7 gap-1 px-2 text-xs has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 pointer-coarse:h-11 [&_svg:not([class*='size-'])]:size-3",
        lg: "h-9 gap-1.5 px-3.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 pointer-coarse:h-11 [&_svg:not([class*='size-'])]:size-4",
        icon: "size-8 pointer-coarse:size-11 [&_svg:not([class*='size-'])]:size-4",
        "icon-xs":
          "size-6 rounded-sm pointer-coarse:size-9 [&_svg:not([class*='size-'])]:size-2.5",
        "icon-sm":
          "size-7 pointer-coarse:size-10 [&_svg:not([class*='size-'])]:size-4",
        "icon-lg":
          "size-9 pointer-coarse:size-11 [&_svg:not([class*='size-'])]:size-4",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

/** The classes of a button, for a link that looks like one. */
function buttonVariants(options?: Parameters<typeof styles>[0]) {
  // A variant's border and size replace the ones every button starts with.
  return cn(styles(options))
}

/** Keeps keyboard focus while it's disabled, such as during a save. */
function Button({
  className,
  variant = "default",
  size = "default",
  focusableWhenDisabled = true,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof styles>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      focusableWhenDisabled={focusableWhenDisabled}
      className={buttonVariants({ variant, size, className })}
      {...props}
    />
  )
}

export { Button, buttonVariants }

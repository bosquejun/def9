import * as React from "react"
import { Autocomplete } from "@base-ui/react/autocomplete"
import { Dialog } from "@base-ui/react/dialog"
import { Search01Icon } from "@hugeicons/core-free-icons"

import { Icon } from "@def9/ui/components/icon"
import { cn } from "@def9/ui/lib/utils"

/**
 * A search dialog: an input over a grouped list, on Base UI's Autocomplete
 * inside its Dialog. The caller filters and orders the groups.
 */
function CommandDialog<Item>({
  open,
  onOpenChange,
  title,
  groups,
  value,
  onValueChange,
  itemToString,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Names the dialog for screen readers. */
  title: string
  groups: readonly { items: readonly Item[] }[]
  value: string
  onValueChange: (value: string) => void
  itemToString: (item: Item) => string
  children: React.ReactNode
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/60 duration-100 supports-backdrop-filter:bg-black/40 supports-backdrop-filter:backdrop-blur-[6px] data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
        <Dialog.Popup
          data-slot="command"
          className="fixed inset-x-0 top-0 z-50 flex h-dvh flex-col overflow-hidden bg-popover text-popover-foreground shadow-popover ring-1 ring-foreground/10 duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] outline-none sm:inset-x-auto sm:top-[12vh] sm:left-1/2 sm:h-auto sm:max-h-[min(30rem,76vh)] sm:w-[calc(100%-2rem)] sm:max-w-xl sm:-translate-x-1/2 sm:rounded-xl data-open:animate-in data-open:fade-in-0 data-open:zoom-in-[0.98] data-closed:animate-out data-closed:fade-out-0"
        >
          <Dialog.Title className="sr-only">{title}</Dialog.Title>
          <Autocomplete.Root
            inline
            open
            autoHighlight="always"
            keepHighlight
            mode="none"
            items={groups as { items: Item[] }[]}
            value={value}
            onValueChange={(next, details) => {
              // Choosing a row must not copy its name into the input.
              if (details.reason !== "item-press") onValueChange(next)
            }}
            itemToStringValue={itemToString}
          >
            {children}
          </Autocomplete.Root>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function CommandInput({
  className,
  children,
  ...props
}: Autocomplete.Input.Props) {
  return (
    <div className="flex shrink-0 items-center gap-space-medium border-b px-space-large">
      <Icon
        icon={Search01Icon}
        className="size-4 shrink-0 text-muted-foreground"
      />
      <Autocomplete.Input
        data-slot="command-input"
        className={cn(
          "h-12 min-w-0 flex-1 bg-transparent text-base caret-blueprint outline-none placeholder:text-muted-foreground sm:text-sm",
          className
        )}
        {...props}
      />
      {children}
    </div>
  )
}

function CommandList({ className, ...props }: Autocomplete.List.Props) {
  return (
    <Autocomplete.List
      data-slot="command-list"
      className={cn(
        "min-h-0 flex-1 scroll-py-space-small overflow-y-auto overscroll-contain p-space-small outline-none empty:p-0",
        className
      )}
      {...props}
    />
  )
}

function CommandGroup({ className, ...props }: Autocomplete.Group.Props) {
  return (
    <Autocomplete.Group
      data-slot="command-group"
      className={cn("not-first:mt-space-small", className)}
      {...props}
    />
  )
}

function CommandGroupLabel({
  className,
  ...props
}: Autocomplete.GroupLabel.Props) {
  return (
    <Autocomplete.GroupLabel
      data-slot="command-group-label"
      className={cn(
        "px-space-medium py-space-xsmall text-xs font-medium text-muted-foreground",
        className
      )}
      {...props}
    />
  )
}

function CommandItem({ className, ...props }: Autocomplete.Item.Props) {
  return (
    <Autocomplete.Item
      data-slot="command-item"
      className={cn(
        "group/command-item flex min-h-9 cursor-default items-center gap-space-medium rounded-md px-space-medium text-sm outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground pointer-coarse:min-h-11",
        className
      )}
      {...props}
    />
  )
}

/** Announces what is loading or missing to screen readers. */
function CommandStatus({ className, ...props }: Autocomplete.Status.Props) {
  return (
    <Autocomplete.Status
      data-slot="command-status"
      className={cn(
        "px-space-large text-sm text-muted-foreground not-empty:py-space-medium",
        className
      )}
      {...props}
    />
  )
}

const CommandCollection = Autocomplete.Collection

function Kbd({ className, ...props }: React.ComponentProps<"kbd">) {
  return (
    <kbd
      data-slot="kbd"
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-sm border px-space-xsmall font-sans text-xs text-muted-foreground",
        className
      )}
      {...props}
    />
  )
}

export {
  CommandCollection,
  CommandDialog,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandList,
  CommandStatus,
  Kbd,
}

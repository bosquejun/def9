import { Icon } from "@def9/ui/components/icon"
import { Input } from "@def9/ui/components/input"
import { Label } from "@def9/ui/components/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@def9/ui/components/select"
import { Tabs, TabsList, TabsTrigger } from "@def9/ui/components/tabs"
import { cn } from "@def9/ui/lib/utils"
import { Search01Icon } from "@hugeicons/core-free-icons"
import { useId, useRef } from "react"

import type { Filters } from "@/lib/directory-filters"

const all = "all"

/** Keeps the page's grid from showing through a control. */
const solid = "rounded-sm bg-background"

/**
 * The search and the filters above the cards. The search is as wide as a card
 * where three fit in a row. On a phone, the types have a row of their own.
 */
export function DirectoryFilters({
  filters: { search, type = all, category },
  categories,
  status,
  onType,
  onChange,
  onLeave,
}: {
  filters: Filters
  /** The ones that a card has. */
  categories: string[]
  /** How many cards are left, once some are left out. */
  status: string
  /** Called for every change to the search, as people type. */
  onType: (search: string) => void
  onChange: (filters: Partial<Filters>) => void
  /** Called when people are done with the search. */
  onLeave: () => void
}) {
  const id = useId()
  const field = useRef<HTMLInputElement>(null)
  return (
    <form
      role="search"
      className="flex flex-wrap items-center gap-space-small @4xl:grid @4xl:grid-cols-3 @4xl:gap-space-medium"
      onSubmit={(event) => {
        event.preventDefault()
        onLeave()
        // A phone's keyboard covers the cards until people leave the field.
        if (matchMedia("(pointer: coarse)").matches) field.current?.blur()
      }}
    >
      <div className={cn(solid, "relative min-w-0 flex-1")}>
        <Label htmlFor={id} className="sr-only">
          Search the directory
        </Label>
        <Icon
          icon={Search01Icon}
          className="pointer-events-none absolute top-1/2 left-space-small size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          ref={field}
          id={id}
          type="search"
          autoComplete="off"
          placeholder="Search"
          value={search}
          onChange={(event) => onType(event.target.value)}
          onBlur={onLeave}
          className="pl-space-xxlarge text-ellipsis"
        />
      </div>
      <div className="contents @4xl:col-span-2 @4xl:flex @4xl:items-center @4xl:gap-space-medium">
        <div className={cn(solid, "w-2/5 @xl:w-40")}>
          <Select
            value={category ?? null}
            onValueChange={(next) => onChange({ category: next ?? undefined })}
          >
            <SelectTrigger aria-label="Category" className="w-full">
              <SelectValue placeholder="Category" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={null}>Any category</SelectItem>
              {categories.map((name) => (
                <SelectItem key={name} value={name}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <p
          role="status"
          className="sr-only text-sm text-muted-foreground tabular-nums @4xl:not-sr-only"
        >
          {status}
        </p>
        <Tabs
          value={type}
          onValueChange={(next: string) =>
            onChange({ type: next === all ? undefined : next })
          }
          className={cn(solid, "w-full @xl:w-fit @4xl:ml-auto")}
        >
          <TabsList
            aria-label="Type"
            className="grid w-full grid-cols-4 @xl:inline-flex @xl:w-fit"
          >
            <TabsTrigger value={all}>All</TabsTrigger>
            <TabsTrigger value="Module">Modules</TabsTrigger>
            <TabsTrigger value="Extension">Extensions</TabsTrigger>
            <TabsTrigger value="Adapter">Adapters</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
    </form>
  )
}

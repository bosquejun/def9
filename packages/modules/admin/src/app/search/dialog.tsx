import {
  CommandCollection,
  CommandDialog,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandList,
  CommandStatus,
  Kbd,
} from "@def9/ui/components/command"
import { Icon } from "@def9/ui/components/icon"
import { Cancel01Icon, Loading03Icon } from "@hugeicons/core-free-icons"
import { useState } from "react"

import { staticGroups, useStaticEntries } from "./entries.ts"
import { highlight } from "./match.ts"
import { useRecordGroups } from "./records.ts"
import type { Entry, EntryGroup } from "./types.ts"

/**
 * Finds pages, actions and records. Records arrive under the pages and actions,
 * so a row never moves from under the pointer while they load.
 */
export function SearchDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [term, setTerm] = useState("")
  const entries = useStaticEntries()
  const records = useRecordGroups(open ? term : "")
  const groups = [...staticGroups(term, entries), ...records.groups]

  function change(next: boolean) {
    onOpenChange(next)
    if (!next) setTerm("")
  }

  function choose(entry: Entry) {
    change(false)
    void entry.choose()
  }

  return (
    <CommandDialog<Entry>
      open={open}
      onOpenChange={change}
      title="Search"
      groups={groups}
      value={term}
      onValueChange={setTerm}
      itemToString={(entry) => entry.title}
    >
      <CommandInput
        aria-label="Search"
        placeholder="Search pages, actions and records"
        onKeyDown={(event) => {
          // Space in an empty field would run the first row.
          if (event.key === " " && !term) event.preventDefault()
        }}
      >
        {records.loading ? (
          <Icon
            icon={Loading03Icon}
            className="size-4 shrink-0 text-muted-foreground motion-safe:animate-spin"
          />
        ) : null}
        <button
          type="button"
          onClick={() => change(false)}
          aria-label="Close search"
          className="flex shrink-0 items-center justify-center rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none max-sm:size-11"
        >
          <Kbd className="max-sm:hidden">Esc</Kbd>
          {/* A phone has no Esc key, and the dialog covers the screen. */}
          <Icon icon={Cancel01Icon} className="size-4 sm:hidden" />
        </button>
      </CommandInput>
      <CommandList>
        {(group: EntryGroup) => (
          <CommandGroup key={group.key} items={group.items}>
            <CommandGroupLabel>{group.label}</CommandGroupLabel>
            <CommandCollection>
              {(entry: Entry) => (
                <Row
                  key={entry.id}
                  entry={entry}
                  term={term}
                  onChoose={() => choose(entry)}
                />
              )}
            </CommandCollection>
          </CommandGroup>
        )}
      </CommandList>
      <CommandStatus>
        {records.failed.length
          ? `Couldn’t search ${records.failed.join(", ").toLowerCase()}. Type again to retry.`
          : groups.length
            ? null
            : records.loading
              ? "Searching…"
              : `Nothing matches “${term.trim()}”.`}
      </CommandStatus>
      <div
        aria-hidden
        className="flex shrink-0 items-center gap-space-large border-t px-space-large py-space-small text-xs text-muted-foreground max-sm:hidden"
      >
        <span className="flex items-center gap-space-xsmall">
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd> to move
        </span>
        <span className="flex items-center gap-space-xsmall">
          <Kbd>↵</Kbd> to choose
        </span>
        {term.trim().length < 2 ? (
          <span className="ml-auto">Type two letters to find records</span>
        ) : null}
      </div>
    </CommandDialog>
  )
}

function Row({
  entry,
  term,
  onChoose,
}: {
  entry: Entry
  term: string
  onChoose: () => void
}) {
  const [before, match, after] = highlight(entry.title, term)
  return (
    <CommandItem value={entry} onClick={onChoose}>
      {entry.icon ? (
        <Icon
          icon={entry.icon}
          className="size-4 shrink-0 text-muted-foreground group-data-highlighted/command-item:text-blueprint-hover"
        />
      ) : null}
      <span className="min-w-0 truncate">
        {before}
        {match ? <span className="font-semibold">{match}</span> : null}
        {after}
      </span>
      <span className="ml-auto flex min-w-0 shrink-0 items-center gap-space-medium pl-space-medium text-xs text-muted-foreground">
        {/* Says what Enter will do. It comes first, so its hidden space leaves no
            gap after the detail. */}
        <span className="invisible flex w-12 items-center justify-end gap-space-xsmall group-data-highlighted/command-item:visible max-sm:hidden">
          {entry.verb}
          <span aria-hidden>↵</span>
        </span>
        {entry.detail ? (
          <span className="max-w-48 truncate">{entry.detail}</span>
        ) : null}
      </span>
    </CommandItem>
  )
}

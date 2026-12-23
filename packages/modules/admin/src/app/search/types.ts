import type { IconData } from "@def9/ui/components/icon"

/** One row of the search dialog. */
export type Entry = {
  id: string
  title: string
  /** Muted text at the right, such as the module or an email. */
  detail?: string | undefined
  icon?: IconData | undefined
  /** What Enter does, shown on the highlighted row. */
  verb: "Open" | "Run"
  keywords?: readonly string[]
  choose(): void | Promise<void>
}

export type EntryGroup = { key: string; label: string; items: Entry[] }

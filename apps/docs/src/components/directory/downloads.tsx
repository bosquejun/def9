import { Icon } from "@def9/ui/components/icon"
import { Download04Icon } from "@hugeicons/core-free-icons"

import { directoryPackage, downloadsOf } from "@/lib/directory"

const short = new Intl.NumberFormat("en", { notation: "compact" })
const full = new Intl.NumberFormat("en")

const inWords = (count: number) =>
  `${full.format(count)} ${count === 1 ? "download" : "downloads"} in the last month`

/** A card's download count, such as 1.2K, for a package that has one. */
export function ShortDownloads({ id }: { id: string }) {
  const count = downloadsOf(directoryPackage(id)?.package)
  if (!count) return null
  return (
    <p className="flex shrink-0 items-center gap-space-xsmall text-xs text-muted-foreground tabular-nums">
      <Icon icon={Download04Icon} className="size-3.5" />
      <span aria-hidden>{short.format(count)}</span>
      <span className="sr-only">{inWords(count)}</span>
    </p>
  )
}

/** The whole count, in words, for a package's own page. */
export function Downloads({ name }: { name: string }) {
  const count = downloadsOf(name)
  return count ? <span className="tabular-nums">{inWords(count)}</span> : null
}

/** A run of sidebar items under one label, or none for the first. */
export type NavGroup<Item> = { label: string | undefined; items: Item[] }

/**
 * Sorts sidebar items into groups by their `group` label. Items without one
 * come first. Named groups keep the order their first item appears in, and
 * gather items with the same label from every module.
 */
export function groupNavItems<Item extends { group?: string | undefined }>(
  items: readonly Item[]
): NavGroup<Item>[] {
  const groups = new Map<string | undefined, Item[]>([[undefined, []]])
  for (const item of items) {
    const label = item.group
    groups.set(label, [...(groups.get(label) ?? []), item])
  }
  return [...groups]
    .map(([label, items]) => ({ label, items }))
    .filter(({ items }) => items.length > 0)
}

/** Whole screens from the registry. */
export const templateNames = ["resources", "users", "settings"] as const

/** Every example with a preview, each at /preview/<name>. */
export const previewNames = [
  ...templateNames,
  "actions",
  "inputs",
  "choices",
  "priority",
  "records",
  "status",
  "identity",
  "loading",
  "dialogs",
  "navigation",
  "sidebar",
  "brand",
] as const
export type PreviewName = (typeof previewNames)[number]

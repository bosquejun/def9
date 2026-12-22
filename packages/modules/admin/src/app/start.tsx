import type { ModuleAdmin } from "@def9/admin-kit/host"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

import { createAdmin } from "./admin.tsx"
import { keepFocus } from "./shell/keep-focus.ts"
import type { AdminOptions } from "../index.ts"
import { applyTheme } from "./theme/theme.ts"

/** Starts the admin with the modules that `def9 build` found in the config. */
export function startAdmin(options: {
  path: string
  branding?: AdminOptions["branding"]
  shellModule?: string
  title: string
  modules: Record<string, ModuleAdmin>
}) {
  applyTheme()
  const root = document.getElementById("root")
  if (!root) throw new Error("The page has no #root element")
  keepFocus()
  createRoot(root).render(<StrictMode>{createAdmin(options)}</StrictMode>)
}

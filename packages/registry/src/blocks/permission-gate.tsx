import type { ReactNode } from "react"
/** Pass the result of usePermission here. The server must authorize the operation. */
export function PermissionGate({
  allowed,
  children,
  fallback = null,
}: {
  allowed: boolean
  children: ReactNode
  fallback?: ReactNode
}) {
  return allowed ? children : fallback
}

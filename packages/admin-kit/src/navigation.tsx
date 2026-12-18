import { Link, useNavigate, useParams } from "@tanstack/react-router"
import { useContext, type ComponentProps } from "react"

import { ModuleAreaContext, useModuleId, type ModuleArea } from "./context.ts"

/** Where a module's page is, under the admin's own path. */
export function modulePath(id: string, path: string) {
  return path === "/" ? `/${id}` : `/${id}${path}`
}

/** Where a module's settings page is, under the admin's /settings. */
export function settingsPath(id: string, path: string) {
  return `/settings${modulePath(id, path)}`
}

/** The path of a module's page in an area, by default the one being shown. */
function useAreaPath(area: ModuleArea | undefined) {
  const id = useModuleId()
  const current = useContext(ModuleAreaContext)
  return (path: string) =>
    (area ?? current) === "settings"
      ? settingsPath(id, path)
      : modulePath(id, path)
}

type ModuleLinkProps = Omit<ComponentProps<"a">, "href"> & {
  /** One of the module's page paths, such as /$id. */
  to: string
  params?: Record<string, string>
  /**
   * Whether `to` is one of the module's pages or its settings pages. Defaults
   * to the kind of page the link is on.
   */
  area?: ModuleArea
}

/** Links to another page of the same module. */
export function ModuleLink({
  to,
  params = {},
  area,
  ...props
}: ModuleLinkProps) {
  const path = useAreaPath(area)
  return <Link {...props} to={path(to)} params={params as never} />
}

/**
 * Returns a function that opens another page of the same module, in the
 * area the current page is in unless `area` says otherwise.
 */
export function useModuleNavigate(area?: ModuleArea) {
  const path = useAreaPath(area)
  const navigate = useNavigate()
  return (to: string, params: Record<string, string> = {}) =>
    navigate({ to: path(to), params: params as never })
}

/** Reads the parts of the page's path, such as `id` in /$id. */
export function useModuleParams<Name extends string>() {
  return useParams({ strict: false }) as Record<Name, string>
}

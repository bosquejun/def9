import {
  ModulesContext,
  modulePath,
  searchRowSchema,
  settingsPath,
} from "@def9/admin-kit/host"
import { useTenant } from "@def9/admin-kit"
import { useQueries } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { PackageIcon } from "@hugeicons/core-free-icons"
import { useContext, useEffect, useState } from "react"

import { useVisible } from "../navigation/navigation.ts"
import { useShell } from "../shell/context.ts"
import type { EntryGroup } from "./types.ts"

const minLength = 2
const delay = 200
const perGroup = 5
const timeLimit = 5_000

function useDebounced(value: string) {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay)
    return () => clearTimeout(timer)
  }, [value])
  return settled
}

type Options = {
  queryKey: readonly unknown[]
  queryFn: (context: { signal: AbortSignal }) => Promise<unknown>
}

/** A module's query options for an operation, such as "users.list". */
function optionsFor(q: unknown, operation: string, input: object) {
  const target = operation
    .split(".")
    .reduce((entry: any, name) => entry?.[name], q as any)
  return target.queryOptions(input) as Options
}

/**
 * Asks each module for its matching records. Each group loads, fails and
 * times out on its own, so one slow module hides nothing else.
 */
export function useRecordGroups(term: string) {
  const { modules } = useShell()
  const installed = useContext(ModulesContext)
  const visible = useVisible()
  const navigate = useNavigate()
  const tenant = useTenant()
  const search = useDebounced(term.trim())
  const enabled = search.length >= minLength

  const sources = Object.entries(modules).flatMap(([id, module]) =>
    module.search.records
      .filter((source) => visible(id, module, source as never))
      .map((source) => ({
        id,
        source,
        q: installed?.get(module.contract)?.q,
      }))
  )
  const results = useQueries({
    queries: sources.map(({ source, q }) => {
      const input = source.paginated ? { search, limit: perGroup } : { search }
      const { queryKey, queryFn } = optionsFor(q, source.operation, input)
      return {
        queryKey,
        queryFn: ({ signal }: { signal: AbortSignal }) =>
          queryFn({
            signal: AbortSignal.any([signal, AbortSignal.timeout(timeLimit)]),
          }),
        enabled,
        retry: false,
        staleTime: 10_000,
      }
    }),
  })

  const groups: EntryGroup[] = []
  const failed: string[] = []
  // Typed but not sent yet counts as loading, so "no results" never flashes.
  let loading =
    sources.length > 0 &&
    term.trim().length >= minLength &&
    term.trim() !== search
  if (!enabled || term.trim().length < minLength) {
    return { groups, failed, loading }
  }
  sources.forEach(({ id, source }, index) => {
    const { data, isError, isFetching } = results[index]!
    loading ||= isFetching
    if (isError) return void failed.push(source.label)
    if (!data) return
    const rows = (
      source.paginated ? (data as { data: unknown }).data : data
    ) as unknown[]
    const items = rows.slice(0, perGroup).map((record, position) => {
      const row = searchRowSchema.parse(source.row(record))
      const path = row.area === "settings" ? settingsPath : modulePath
      return {
        id: `record:${id}:${source.operation}:${position}`,
        title: row.title,
        detail: row.detail,
        icon: source.icon ?? PackageIcon,
        verb: "Open" as const,
        choose() {
          if (row.tenant) return tenant.open(row.tenant)
          void navigate({
            to: path(id, row.to ?? "/"),
            params: row.params as never,
          })
        },
      }
    })
    if (items.length) {
      groups.push({
        key: `${id}:${source.operation}`,
        label: source.label,
        items,
      })
    }
  })
  return { groups, failed, loading }
}

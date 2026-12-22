"use client"
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from "@def9/ui/components/table"
import { Button } from "@def9/ui/components/button"
import type { ReactNode } from "react"
export function ResourceTable<T extends { id: string }>({
  caption,
  rows,
  columns,
  page,
  onPage,
  size = 5,
}: {
  caption: string
  rows: readonly T[]
  columns: Record<string, (row: T) => ReactNode>
  page: number
  onPage: (page: number) => void
  size?: number
}) {
  const limit = Math.max(1, Math.floor(size))
  const pages = Math.max(1, Math.ceil(rows.length / limit))
  const current = Math.min(pages, Math.max(1, page))
  return (
    <div className="grid min-w-0 gap-space-small">
      <Table aria-label={caption}>
        <TableHeader>
          <TableRow>
            {Object.keys(columns).map((name) => (
              <TableHead key={name}>{name}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.slice((current - 1) * limit, current * limit).map((row) => (
            <TableRow key={row.id}>
              {Object.entries(columns).map(([key, cell]) => (
                <TableCell key={key}>{cell(row)}</TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {pages > 1 && (
        <div className="flex items-center justify-end gap-space-small">
          <Button
            variant="outline"
            disabled={current === 1}
            onClick={() => onPage(current - 1)}
          >
            Previous
          </Button>
          <span aria-live="polite">
            {current} / {pages}
          </span>
          <Button
            variant="outline"
            disabled={current === pages}
            onClick={() => onPage(current + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  )
}

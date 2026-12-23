"use client"

import {
  ArrowDown01Icon,
  ArrowUp01Icon,
  ArrowUpDownIcon,
} from "@hugeicons/core-free-icons"
import { Button } from "@def9/ui/components/button"
import { Icon } from "@def9/ui/components/icon"
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@def9/ui/components/table"
import type {
  Header,
  ReactTable,
  RowData,
  TableFeatures,
} from "@tanstack/react-table"
import type { ReactNode } from "react"

function DataTable<TFeatures extends TableFeatures, TData extends RowData>({
  table,
  caption,
  empty = "No results.",
}: {
  table: ReactTable<TFeatures, TData, unknown>
  caption: string
  empty?: ReactNode
}) {
  const rows = table.getRowModel().rows
  const columnCount = table.getLeafHeaders().length

  return (
    <Table>
      <TableCaption className="sr-only">{caption}</TableCaption>
      <TableHeader>
        {table.getHeaderGroups().map((group) => (
          <TableRow key={group.id} className="hover:bg-transparent">
            {group.headers.map((header) => (
              <DataTableHead key={header.id} header={header}>
                <table.FlexRender header={header} />
              </DataTableHead>
            ))}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {rows.map((row) => {
          const cells: ReturnType<typeof row.getAllCells> =
            "getVisibleCells" in row &&
            typeof row.getVisibleCells === "function"
              ? row.getVisibleCells()
              : row.getAllCells()
          const selected =
            "getIsSelected" in row &&
            typeof row.getIsSelected === "function" &&
            row.getIsSelected()
          return (
            <TableRow
              key={row.id}
              data-state={selected ? "selected" : undefined}
            >
              {cells.map((cell) => (
                <TableCell key={cell.id}>
                  <table.FlexRender cell={cell} />
                </TableCell>
              ))}
            </TableRow>
          )
        })}
        {rows.length === 0 && (
          <TableRow className="hover:bg-transparent">
            <TableCell
              colSpan={Math.max(1, columnCount)}
              className="h-20 text-center whitespace-normal text-muted-foreground"
            >
              {empty}
            </TableCell>
          </TableRow>
        )}
      </TableBody>
    </Table>
  )
}

function DataTableHead<TFeatures extends TableFeatures, TData extends RowData>({
  header,
  children,
}: {
  header: Header<TFeatures, TData, unknown>
  children: ReactNode
}) {
  const { column, colSpan, isPlaceholder, subHeaders } = header
  if (isPlaceholder) return <TableHead colSpan={colSpan} />
  if (subHeaders.length > 0) {
    return (
      <TableHead colSpan={colSpan} scope="colgroup">
        {children}
      </TableHead>
    )
  }

  if (
    !(
      "getCanSort" in column &&
      typeof column.getCanSort === "function" &&
      column.getCanSort()
    ) ||
    !("getIsSorted" in column && typeof column.getIsSorted === "function") ||
    !("getSortIndex" in column && typeof column.getSortIndex === "function") ||
    !(
      "getToggleSortingHandler" in column &&
      typeof column.getToggleSortingHandler === "function"
    )
  ) {
    return <TableHead scope="col">{children}</TableHead>
  }

  const sort = column.getIsSorted()
  const ariaSort =
    column.getSortIndex() === 0
      ? sort === "asc"
        ? "ascending"
        : "descending"
      : undefined
  const sortIcon =
    sort === "asc"
      ? ArrowUp01Icon
      : sort === "desc"
        ? ArrowDown01Icon
        : ArrowUpDownIcon
  return (
    <TableHead scope="col" aria-sort={ariaSort}>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="-mx-space-small gap-space-xsmall px-space-small text-xs"
        onClick={column.getToggleSortingHandler()}
      >
        {children}
        <Icon icon={sortIcon} className="size-3" />
      </Button>
    </TableHead>
  )
}

type PaginatedTable = {
  state: { pagination: { pageIndex: number } }
  getPageCount: () => number
  getCanPreviousPage: () => boolean
  getCanNextPage: () => boolean
  previousPage: () => void
  nextPage: () => void
}

function DataTablePagination({ table }: { table: PaginatedTable }) {
  const count = table.getPageCount()
  if (count === 0) return null

  const page = table.state.pagination.pageIndex + 1
  return (
    <div className="flex flex-wrap items-center justify-end gap-space-small border-t pt-space-small">
      <p
        role="status"
        className="me-auto text-xs text-muted-foreground tabular-nums"
      >
        {count > 0 ? `Page ${page} of ${count}` : `Page ${page}`}
      </p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={!table.getCanPreviousPage()}
        onClick={() => table.previousPage()}
      >
        Previous
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={!table.getCanNextPage()}
        onClick={() => table.nextPage()}
      >
        Next
      </Button>
    </div>
  )
}

export { DataTable, DataTablePagination }
export {
  createColumnHelper,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  columnFilteringFeature,
  filterFns,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  sortFns,
  tableFeatures,
  useTable,
  type ColumnDef,
} from "@tanstack/react-table"

"use client"
import { Badge } from "@def9/ui/components/badge"
import {
  DataTable,
  DataTablePagination,
  createColumnHelper,
  createPaginatedRowModel,
  createSortedRowModel,
  rowPaginationFeature,
  rowSortingFeature,
  sortFns,
  tableFeatures,
  useTable,
} from "@def9/ui/components/data-table"

type Request = { id: string; title: string; open: boolean }

const features = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  sortFns,
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
})
const column = createColumnHelper<typeof features, Request>()
const columns = column.columns([
  column.accessor("title", { header: "Request" }),
  column.accessor("open", {
    header: "Status",
    cell: ({ getValue }) => (
      <Badge variant={getValue() ? "info" : "secondary"}>
        {getValue() ? "Open" : "Closed"}
      </Badge>
    ),
  }),
])

export function Requests({ rows }: { rows: Request[] }) {
  const table = useTable({
    features,
    columns,
    data: rows,
    getRowId: (row) => row.id,
  })
  return (
    <>
      <DataTable table={table} caption="Requests" empty="No requests yet." />
      <DataTablePagination table={table} />
    </>
  )
}

const tasks = [
  { id: "1", title: "Review copy", open: true },
  { id: "2", title: "Check links", open: false },
]
export default function Example() {
  return <Requests rows={tasks} />
}

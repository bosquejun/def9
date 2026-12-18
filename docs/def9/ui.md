# UI for modules and websites

Use `@def9/ui` from a module's React admin screens or a standalone React website. The Def9 admin loads the shared styles and toast host. In a website with Tailwind CSS v4, import `@def9/ui/globals.css` from your stylesheet and put the `dark` class on the page root for the dark theme.

| Import from `@def9/ui/components/` | Use |
| --- | --- |
| `avatar` | Identity with `AvatarImage` and `AvatarFallback`. Use initials as a fallback, and give the avatar an accessible name when it is the sole identity label. |
| `badge` | Short labels with neutral, information, success, warning, and destructive variants. Include a text label such as “Published” or “Failed”. |
| `alert` | Persistent information with `AlertTitle`, `AlertDescription`, and an optional `AlertAction`. Use `role="alert"` for urgent messages inserted after an action. |
| `form-message` | An announced error that belongs to an entire form. Keep field-specific messages beside their fields. |
| `sonner` | Brief confirmation with `toast.success("Changes saved")`. Mount one `<Toaster />` in a standalone website. Keep errors that need a response visible beside the task. |
| `table` | Semantic markup for a small static table. |
| `data-table` | Typed rows, sortable column headers, a named table, empty results, and optional pagination controls. |

## Forms

| Import from `@def9/ui/components/` | Use |
| --- | --- |
| `input` | Single-line input for text, search, email, and passwords. |
| `labelled-input` | An input with an associated label, hint, and field error. |
| `textarea` | Multiline text. |
| `select` | Choose from a list of known options. |
| `checkbox` | Choose independent options or acknowledge a condition. |
| `radio-group` | Choose one option from a short list that stays visible. |
| `switch` | Toggle a setting on or off. |
| `label` and `field` | Label controls and lay out hints, errors, and groups. |
| `button` | Submit a form or run another action. |

Pair a `FieldLabel` with the control’s `id`. Connect hints and errors with `aria-describedby`, and set `aria-invalid` on the control when its value is invalid. For a `Select`, put the ID and ARIA attributes on `SelectTrigger`, and put the form `name` on `Select`.

```tsx
import { useId } from "react"
import { Field, FieldLabel } from "@def9/ui/components/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@def9/ui/components/select"

const priorities = [
  { value: "normal", label: "Normal" },
  { value: "high", label: "High" },
]

export function PriorityField() {
  const id = useId()
  return (
    <Field>
      <FieldLabel htmlFor={id}>Priority</FieldLabel>
      <Select name="priority" items={priorities} defaultValue="normal">
        <SelectTrigger id={id} className="w-full">
          <SelectValue placeholder="Choose a priority" />
        </SelectTrigger>
        <SelectContent>
          {priorities.map(({ value, label }) => (
            <SelectItem key={value} value={value}>{label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  )
}
```

## Data tables

Create a TanStack table with the features your list needs. Pass its instance to `DataTable`. The column definitions own cell content, so a module can add badges, links, or row actions. Set `enableSorting: false` on columns with interactive headers.

```tsx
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
  const table = useTable({ features, columns, data: rows, getRowId: (row) => row.id })
  return (
    <>
      <DataTable table={table} caption="Requests" empty="No requests yet." />
      <DataTablePagination table={table} />
    </>
  )
}
```

Modules can add search, filters, and selection through TanStack features, or keep that state in their URL and pass it through to their queries. For API-driven lists, configure the applicable manual features, and use cursor controls when the API returns cursors. Handle loading and request errors in the surrounding screen.

Medusa UI informed the component inventory and the split between simple tables and data tables. See [Medusa UI](https://docs.medusajs.com/ui), [Medusa Data Table](https://docs.medusajs.com/ui/components/data-table), and [TanStack Table features](https://tanstack.com/table/latest/docs/guide/features).

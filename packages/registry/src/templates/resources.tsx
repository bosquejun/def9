"use client"
import { useState } from "react"
import { Button } from "@def9/ui/components/button"
import { PageHeader } from "../blocks/page-header.tsx"
import { ResourceTable } from "../blocks/resource-table.tsx"
import { ResourceForm } from "../blocks/resource-form.tsx"
import { FilterBar } from "../blocks/filter-bar.tsx"
import { DeleteConfirmation } from "../blocks/delete-confirmation.tsx"
import { EmptyResults } from "../blocks/empty-results.tsx"

export default function Resources() {
  const [rows, setRows] = useState([
    { id: "1", title: "Review launch copy" },
    { id: "2", title: "Invite editors" },
    { id: "3", title: "Check links" },
  ])
  const [edit, setEdit] = useState<string>()
  const [page, setPage] = useState(1)
  const [term, setTerm] = useState("")
  const filtered = rows.filter((r) =>
    r.title.toLowerCase().includes(term.toLowerCase())
  )
  return (
    <div className="grid gap-space-medium">
      <PageHeader
        title="Tasks"
        actions={
          <Button onClick={() => setEdit(edit === undefined ? "" : undefined)}>
            {edit === undefined ? "New task" : "Cancel"}
          </Button>
        }
      />
      {edit !== undefined && (
        <ResourceForm
          key={edit}
          initial={rows.find((r) => r.id === edit)?.title}
          onSave={async (title) => {
            setRows(
              edit
                ? rows.map((r) => (r.id === edit ? { ...r, title } : r))
                : [{ id: crypto.randomUUID(), title }, ...rows]
            )
            setEdit(undefined)
            setTerm("")
            setPage(1)
          }}
        />
      )}
      <FilterBar
        label="Find tasks"
        value={term}
        onChange={(v) => {
          setTerm(v)
          setPage(1)
        }}
      />
      {filtered.length ? (
        <ResourceTable
          caption="Tasks"
          rows={filtered}
          page={page}
          onPage={setPage}
          size={2}
          columns={{
            Task: (r) => (
              <Button variant="link" onClick={() => setEdit(r.id)}>
                {r.title}
              </Button>
            ),
            Actions: (r) => (
              <DeleteConfirmation
                name={r.title}
                onDelete={async () => {
                  setRows(rows.filter((row) => row.id !== r.id))
                  if (edit === r.id) setEdit(undefined)
                }}
              />
            ),
          }}
        />
      ) : (
        <EmptyResults filtered={!!term} />
      )}
    </div>
  )
}

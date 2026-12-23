import { EmptyState } from "@def9/ui/components/empty-state"
export function EmptyResults({ filtered }: { filtered: boolean }) {
  return (
    <div role="status">
      <EmptyState>
        {filtered ? "No matches. Try a shorter search." : "No records yet."}
      </EmptyState>
    </div>
  )
}

/** A failure that belongs to the whole form. Screen readers announce it. */
export function FormMessage({ error }: { error: unknown }) {
  return (
    <div role="alert" className="text-sm text-error empty:hidden">
      {typeof error === "string" ? error : null}
    </div>
  )
}

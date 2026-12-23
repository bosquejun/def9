import { Icon } from "@def9/ui/components/icon"
import { MultiplicationSignCircleIcon } from "@hugeicons/core-free-icons"

/** A failure that belongs to the whole form. Screen readers announce it. */
export function FormMessage({ error }: { error: unknown }) {
  return (
    <div
      data-slot="form-message"
      role="alert"
      className="flex items-start gap-space-small text-sm wrap-anywhere text-error empty:hidden"
    >
      {typeof error === "string" && error ? (
        <>
          <Icon
            icon={MultiplicationSignCircleIcon}
            className="mt-0.5 size-4 shrink-0"
          />
          <span>{error}</span>
        </>
      ) : null}
    </div>
  )
}

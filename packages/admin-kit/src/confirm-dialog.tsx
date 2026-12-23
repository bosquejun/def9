import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@def9/ui/components/alert-dialog"
import { FormMessage } from "@def9/ui/components/form-message"
import { useState, type ReactElement, type ReactNode } from "react"

/**
 * Asks before a delete or remove goes through. The trigger is the button the
 * page shows, in the destructive variant. The dialog names what is lost, and
 * its own destructive button runs `onConfirm`. It stays open while that
 * runs, and shows the error if it fails, so the person can try again.
 */
export function ConfirmDialog({
  trigger,
  title,
  description,
  confirmLabel,
  pendingLabel,
  dismissLabel = "Cancel",
  onConfirm,
}: {
  /** The button that opens the dialog, such as `<Button variant="destructive">Remove</Button>`. */
  trigger: ReactElement
  /** The question, naming the thing: "Remove editor?" */
  title: ReactNode
  /** What is lost, and whether it can be undone. */
  description: ReactNode
  /** The action's verb, such as "Remove role". */
  confirmLabel: string
  /** Shown on the button while it runs, such as "Removing…". */
  pendingLabel: string
  /**
   * The button that closes the dialog. Defaults to "Cancel". Name what stays,
   * such as "Keep plan", when the action itself cancels something.
   */
  dismissLabel?: string
  onConfirm: () => Promise<unknown>
}) {
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string>()

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        // Closing mid-request would hide whether it worked.
        if (pending) return
        setOpen(next)
        setError(undefined)
      }}
    >
      <AlertDialogTrigger render={trigger} />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <FormMessage error={error} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>
            {dismissLabel}
          </AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={pending}
            onClick={async () => {
              setPending(true)
              setError(undefined)
              try {
                await onConfirm()
                setOpen(false)
              } catch (failure) {
                setError(
                  failure instanceof Error
                    ? failure.message
                    : "That didn’t work. Try again."
                )
              } finally {
                setPending(false)
              }
            }}
          >
            {pending ? pendingLabel : confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

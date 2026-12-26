import { Def9Error } from "@def9/client"
import { useMutation } from "@tanstack/react-query"

import { useShell } from "../shell/context.ts"

/** Saves whether the app shares usage data. */
export function useSaveUsage(onSaved: () => void) {
  const { q } = useShell()
  const { mutate, isPending, variables, error } = useMutation(
    q.chooseUsage.mutationOptions()
  )
  return {
    save: (shares: boolean) => mutate({ shares }, { onSuccess: onSaved }),
    /** What is being saved, until the server answers. */
    saving: isPending ? variables.shares : undefined,
    error: error
      ? error instanceof Def9Error
        ? error.message
        : "Something unexpected went wrong."
      : undefined,
  }
}

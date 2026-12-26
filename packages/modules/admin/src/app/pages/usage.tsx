import { AdminPage } from "@def9/admin-kit"
import { FormMessage } from "@def9/ui/components/form-message"
import { toast } from "@def9/ui/components/sonner"
import { useSuspenseQuery } from "@tanstack/react-query"

import { useShell } from "../shell/context.ts"
import { ShareSwitch, UsageDocsLink } from "../usage/share-switch.tsx"
import { useSaveUsage } from "../usage/use-usage.ts"

/** Where an admin changes what the app shares with Def9. */
export function UsageData() {
  const { access, q } = useShell()
  const { data } = useSuspenseQuery(q.getUsageChoice.queryOptions({}))
  const { save, saving, error } = useSaveUsage(() => {
    toast.success("Usage data setting saved")
    void access.queryClient.invalidateQueries({
      queryKey: access.options.queryKey,
    })
  })
  return (
    <AdminPage
      title="Usage data"
      width="narrow"
      description="What this app shares with Def9. It applies to the whole app, not only to you."
    >
      <div className="grid gap-space-large">
        {data.disabledBy && (
          <p className="text-sm text-pretty text-muted-foreground">
            The server has usage data turned off with{" "}
            <code className="font-mono">{data.disabledBy}</code>, so this app
            sends nothing, whatever you choose here.
          </p>
        )}
        <ShareSwitch
          checked={saving ?? data.shares ?? false}
          onChange={save}
          disabled={saving !== undefined}
        />
        <FormMessage error={error} />
        <div>
          <UsageDocsLink />
        </div>
      </div>
    </AdminPage>
  )
}

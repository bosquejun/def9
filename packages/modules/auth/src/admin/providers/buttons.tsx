import { useModule } from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { FormMessage } from "@def9/ui/components/form-message"
import { ProviderMark } from "@def9/ui/components/provider-mark"
import { Separator } from "@def9/ui/components/separator"
import { useSuspenseQuery } from "@tanstack/react-query"

import { contract } from "../../contract.ts"
import type { useProviderPage } from "./page.ts"

/** Where people can sign in from besides the form. Usually this is empty. */
export function useSignInProviders() {
  const { q } = useModule(contract)
  const { queryFn, ...options } = q.listSignInProviders.queryOptions()
  const { data } = useSuspenseQuery({
    ...options,
    // The form works without them, so a failure must not take it away.
    queryFn: (context) => queryFn(context).catch(() => []),
    staleTime: Number.POSITIVE_INFINITY,
  })
  return data
}

/** Below the sign-in form, a button for each provider. */
export function ProviderButtons({
  providers,
  page,
}: {
  providers: readonly { id: string; name: string }[]
  page: ReturnType<typeof useProviderPage>
}) {
  if (!providers.length) return null
  return (
    <div className="grid gap-space-medium">
      <div className="flex items-center gap-space-medium text-sm text-muted-foreground">
        <Separator className="flex-1" />
        or
        <Separator className="flex-1" />
      </div>
      {providers.map(({ id, name }) => (
        <Button
          key={id}
          variant="outline"
          className="h-11 gap-space-small text-sm"
          disabled={page.opening !== null}
          onClick={() => page.open(id)}
        >
          <ProviderMark provider={id} />
          {page.opening === id ? `Opening ${name}…` : `Continue with ${name}`}
        </Button>
      ))}
      <FormMessage error={page.error?.message} />
    </div>
  )
}

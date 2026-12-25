import { Button } from "@def9/ui/components/button"
import { FormMessage } from "@def9/ui/components/form-message"
import { ProviderMark } from "@def9/ui/components/provider-mark"
import { Separator } from "@def9/ui/components/separator"
import { useMutation, useQuery } from "@tanstack/react-query"

import { q, signInProviders } from "@/lib/api.ts"
import { openProviderPage } from "@/lib/provider-page.ts"

/** The other ways to sign in. Shows nothing while the app has none set up. */
export function ProviderButtons({ goingTo }: { goingTo: string }) {
  const { data: providers = [] } = useQuery(signInProviders)
  const start = useMutation({
    ...q.auth.startProviderSignIn.mutationOptions({ invalidate: false }),
    onSuccess: ({ url }) => openProviderPage(url, goingTo),
  })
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
          disabled={start.isPending}
          onClick={() =>
            start.mutate({
              provider: id,
              returnTo: `${window.location.origin}/sign-in/return`,
            })
          }
        >
          <ProviderMark provider={id} />
          Continue with {name}
        </Button>
      ))}
      <FormMessage error={start.error?.message} />
    </div>
  )
}

import { Button } from "@def9/ui/components/button"
import { LogoMark } from "@def9/ui/components/logo"
import { useMutation, useQuery } from "@tanstack/react-query"
import { Outlet, useNavigate } from "@tanstack/react-router"

import { session } from "@/lib/api.ts"

/** The frame of the signed-in pages. */
export function AppLayout() {
  const navigate = useNavigate()
  const { data } = useQuery(session.queryOptions())
  const signOut = useMutation({
    ...session.signOut(),
    onSuccess: () => navigate({ to: "/sign-in" }),
  })

  return (
    <div className="app-shell flex h-svh flex-col md:px-space-small md:pb-space-small">
      <header className="flex h-13 shrink-0 items-center justify-between gap-space-medium px-space-large md:px-space-small">
        <span className="flex shrink-0 items-center gap-space-small text-sm font-semibold">
          <LogoMark className="h-7" />
          Def9 Sample
        </span>
        <div className="flex min-w-0 items-center gap-space-small">
          <span className="truncate text-[0.8125rem] text-muted-foreground">
            {data?.user.name ?? data?.user.email}
          </span>
          <Button
            variant="ghost"
            disabled={signOut.isPending}
            onClick={() => signOut.mutate()}
          >
            Sign out
          </Button>
        </div>
      </header>
      <main className="workspace-inset min-h-0 flex-1 overflow-auto border-t md:rounded-xl md:border">
        <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col gap-space-large px-space-large py-space-large md:py-space-xlarge">
          {signOut.error ? (
            <p role="alert" className="text-sm text-error">
              {signOut.error.message}
            </p>
          ) : null}
          <Outlet />
        </div>
      </main>
    </div>
  )
}

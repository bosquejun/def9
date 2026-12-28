// Session options for TanStack Query, in any UI framework. Only types come
// from TanStack, and nothing here may import the server.
import { Def9Error } from "@def9/core"
import type {
  DataTag,
  MutationFunctionContext,
  QueryClient,
} from "@tanstack/query-core"

type SessionKey = readonly [module: string, name: "currentSession"]

type Mutation<Data, Variables> = {
  mutationFn: (
    variables: Variables,
    context: MutationFunctionContext
  ) => Promise<Data>
}

/** What a provider adds to the address of the page people come back to. */
type ProviderAnswer = {
  state: string
  code: string
  /** An invite they had before they left, for an app that turned sign-up off. */
  invite?: string
}

/** The auth module's options from `createQueryOptions()`, by the shape used here. */
type AuthQueryOptions<Session, SignIn, SignUp, SignOut, Setup> = {
  getSession: {
    queryKey(): readonly [module: string, ...path: unknown[]]
    queryOptions(): {
      queryFn: (context: { signal: AbortSignal }) => Promise<Session>
      retry: (failureCount: number, error: Def9Error) => boolean
    }
  }
  signIn: { mutationOptions(settings: { invalidate: false }): SignIn }
  signUp: { mutationOptions(settings: { invalidate: false }): SignUp }
  signOut: { mutationOptions(settings: { invalidate: false }): SignOut }
  completeSetup: { mutationOptions(settings: { invalidate: false }): Setup }
  finishProviderSignIn: {
    mutationOptions(settings: {
      invalidate: false
    }): Mutation<Session, ProviderAnswer>
  }
}

/**
 * Options for showing who is signed in, and for signing in and out. Changing
 * the session drops everything the cache held for the previous user.
 * @param auth The auth module's part of `createQueryOptions()`.
 */
export function createSessionOptions<
  Session,
  SignIn extends Mutation<unknown, never>,
  SignUp extends Mutation<unknown, never>,
  SignOut extends Mutation<unknown, never>,
  Setup extends Mutation<unknown, never>,
>(auth: AuthQueryOptions<Session, SignIn, SignUp, SignOut, Setup>) {
  const { queryFn, retry } = auth.getSession.queryOptions()
  // Under the module's own key, so invalidating the module includes it.
  const sessionKey: SessionKey = [
    auth.getSession.queryKey()[0],
    "currentSession",
  ]
  const session = {
    queryKey: sessionKey as unknown as DataTag<
      SessionKey,
      Session | null,
      Def9Error
    >,
    async queryFn(context: { signal: AbortSignal }): Promise<Session | null> {
      try {
        return await queryFn(context)
      } catch (error) {
        if (error instanceof Def9Error && error.code === "UNAUTHENTICATED") {
          return null
        }
        throw error
      }
    },
    retry,
    // Only these mutations and an expired session change it.
    staleTime: Number.POSITIVE_INFINITY,
  }

  /** Forgets the previous user's data, but keeps the session query on screen. */
  async function forget(client: QueryClient) {
    const isOther = ({ queryKey }: { queryKey: readonly unknown[] }) =>
      queryKey[0] !== sessionKey[0] || queryKey[1] !== sessionKey[1]
    // A request already under way could still bring back the old user's data.
    await client.cancelQueries()
    client.removeQueries({ predicate: isOther })
  }

  function changing<Options extends Mutation<unknown, never>>(
    options: Options,
    settle: (client: QueryClient) => unknown
  ): Options & { gcTime: 0 } {
    const { mutationFn } = options
    return {
      ...options,
      // The cache would otherwise keep the password for minutes.
      gcTime: 0,
      async mutationFn(variables: never, context: MutationFunctionContext) {
        const data = await mutationFn(variables, context)
        await forget(context.client)
        await settle(context.client)
        return data
      },
    }
  }

  /** Asks the server, because an app can create accounts without starting a session. */
  const load = (client: QueryClient) =>
    client
      .fetchQuery({ ...session, staleTime: 0 })
      .catch(() => client.resetQueries({ queryKey: sessionKey }))
  const clear = (client: QueryClient) =>
    client.setQueryData<Session | null>(sessionKey, null)
  const settings = { invalidate: false } as const

  /** By client, so a server that renders pages keeps each visitor's apart. */
  const finishing = new WeakMap<QueryClient, Map<string, Promise<Session>>>()

  return {
    /** The signed-in user and their roles, or `null` for a visitor. */
    queryOptions: () => session,
    signIn: () => changing(auth.signIn.mutationOptions(settings), load),
    signUp: () => changing(auth.signUp.mutationOptions(settings), load),
    completeSetup: () =>
      changing(auth.completeSetup.mutationOptions(settings), load),
    signOut: () => changing(auth.signOut.mutationOptions(settings), clear),
    /**
     * Signs in the person who came back from a provider such as Google. Call
     * it from the page they came back to, with the `state` and `code` in its
     * address. The code works once, so calling it again with the same `state`
     * waits for the first call, as when React runs an effect twice.
     */
    finishProviderSignIn(client: QueryClient, answer: ProviderAnswer) {
      const started = finishing.get(client) ?? new Map()
      finishing.set(client, started)
      const { state } = answer
      const earlier: Promise<Session> | undefined = started.get(state)
      if (earlier) return earlier
      const { mutationFn } = changing(
        auth.finishProviderSignIn.mutationOptions(settings),
        load
      )
      const finished = mutationFn(answer, { client, meta: undefined })
      started.set(state, finished)
      // The code may still be good if the server was out of reach.
      finished.catch(() => started.delete(state))
      return finished
    },
    /**
     * Treats the visitor as signed out, after a call fails with
     * `UNAUTHENTICATED` because the session expired or was ended elsewhere.
     */
    async expire(client: QueryClient) {
      await forget(client)
      clear(client)
    },
  }
}

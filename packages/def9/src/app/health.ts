import type { Databases } from "./databases.ts"

const timeoutMs = 3000

async function withTimeout(work: Promise<unknown>) {
  let timer: NodeJS.Timeout | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () =>
        reject(new Error(`The database didn't answer within ${timeoutMs} ms`)),
      timeoutMs
    )
  })
  try {
    await Promise.race([work, timeout])
  } finally {
    clearTimeout(timer)
  }
}

/** Builds the check behind the health route, which throws why the app can't serve requests. */
export function createHealthCheck(
  databases: Databases,
  isClosing: () => boolean
) {
  let checking: Promise<void> | undefined

  async function pingAll() {
    await Promise.all(
      databases.opened.map(async ({ connection }) => connection.ping?.())
    )
  }

  return async () => {
    if (isClosing()) throw new Error("The app is shutting down")
    // Anyone can call the route, so calls that overlap share one check. It
    // isn't replaced until it settles, or a stuck database would collect them.
    checking ??= pingAll().finally(() => (checking = undefined))
    await withTimeout(checking)
  }
}

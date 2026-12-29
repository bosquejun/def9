import { cache } from "react"

/** React keeps this for one render of one page. Anywhere else, every call makes a new one. */
const memory = cache(() => new Map<string, Promise<unknown>>())

/** Whether a Server Component is rendering, rather than an action, a Route Handler or a script running. */
export const isRendering = () => memory() === memory()

/** Runs `work` once for each key while a page renders, and every time elsewhere. */
export function remember<Result>(key: string, work: () => Promise<Result>) {
  const kept = memory()
  const earlier = kept.get(key)
  if (earlier) return earlier as Promise<Result>
  const result = work()
  kept.set(key, result)
  return result
}

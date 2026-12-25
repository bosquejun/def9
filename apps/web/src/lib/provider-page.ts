const leftKey = "sample-page-left"

/** Opens a provider's page, and remembers where the person was going. */
export function openProviderPage(url: string, goingTo: string) {
  sessionStorage.setItem(leftKey, goingTo)
  window.location.assign(url)
}

/** Where someone was going when they left for a provider. */
export const pageLeft = () => sessionStorage.getItem(leftKey) ?? "/"

/**
 * What the provider added to this page's address. Read from the browser,
 * because the router takes a code with only digits for a number.
 */
export function providerAnswer() {
  const answer = new URLSearchParams(window.location.search)
  return { state: answer.get("state"), code: answer.get("code") }
}

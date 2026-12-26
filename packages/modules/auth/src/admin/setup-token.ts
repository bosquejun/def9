import { useEffect, useState } from "react"

const readToken = () =>
  new URLSearchParams(window.location.hash.slice(1)).get("token") ?? ""

/**
 * The token from the setup link in the app's log. It comes after the #, which
 * browsers never send to a server, and leaves the address once it's read.
 */
export function useLinkToken(onToken: (token: string) => void) {
  const [token, setToken] = useState(readToken)

  useEffect(() => {
    function take() {
      const next = readToken()
      if (!next) return
      const { pathname, search } = window.location
      window.history.replaceState(window.history.state, "", pathname + search)
      setToken(next)
      onToken(next)
    }
    take()
    // Opening a newer link in the same tab only changes what follows the #.
    window.addEventListener("hashchange", take)
    return () => window.removeEventListener("hashchange", take)
  }, [onToken])

  return token
}

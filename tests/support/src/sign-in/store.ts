import { createHash, randomBytes, randomInt } from "node:crypto"

export type ProviderId = "google" | "github"

/** Someone's account at Google or GitHub, as far as the stand-in knows it. */
export type FakeAccount = {
  id: string
  name: string | null
  email: string | null
  emailVerified: boolean
}

type Grant = {
  provider: ProviderId
  account: FakeAccount
  returnTo: string
  codeChallenge: string
  nonce: string | null
  expiresAt: number
}

const newToken = () => randomBytes(12).toString("hex")

/**
 * GitHub's codes are 20 hex characters, so now and then one has only digits. A
 * page that reads it as a number loses the last ones, so here they all do.
 */
const newCode = {
  google: newToken,
  github: () => Array.from({ length: 20 }, () => randomInt(1, 10)).join(""),
}

/** Why the stand-in refuses a request, in the provider's own words. */
export class ProviderRefusal extends Error {
  readonly code: string

  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

/** What the stand-in remembers, and what people do on the providers' own pages. */
export function createStore() {
  const accounts: Record<ProviderId, FakeAccount[]> = { google: [], github: [] }
  const clients: Record<
    ProviderId,
    { clientId: string; clientSecret: string }
  > = {
    // Put together here, so that no scanner takes them for real ones.
    google: {
      clientId: ["standin", "apps", "googleusercontent", "com"].join("."),
      clientSecret: ["GOCSPX", "standin"].join("-"),
    },
    github: {
      clientId: ["Ov23li", "standin"].join(""),
      clientSecret: ["standin", "github", "secret"].join("-"),
    },
  }
  const grants = new Map<string, Grant>()
  const tokens = new Map<string, FakeAccount>()
  /** The addresses the app registered. Any address counts while there are none. */
  const returnAddresses = new Set<string>()
  let numbers = 1000

  /** Checks the address an app sent someone to, as the provider's page does. */
  function readRequest(provider: ProviderId, url: URL) {
    const get = (name: string) => url.searchParams.get(name) ?? ""
    const returnTo = get("redirect_uri")
    if (get("client_id") !== clients[provider].clientId) {
      throw new ProviderRefusal("invalid_client", "There is no such app")
    }
    if (returnAddresses.size > 0 && !returnAddresses.has(returnTo)) {
      throw new ProviderRefusal(
        "redirect_uri_mismatch",
        `${returnTo} isn't registered`
      )
    }
    if (get("code_challenge_method") !== "S256" || !get("code_challenge")) {
      throw new ProviderRefusal("invalid_request", "PKCE is missing")
    }
    if (provider === "google") {
      const scopes = get("scope").split(" ")
      if (get("response_type") !== "code" || !scopes.includes("openid")) {
        throw new ProviderRefusal(
          "invalid_request",
          "That isn't OpenID Connect"
        )
      }
    }
    return {
      returnTo,
      state: get("state"),
      codeChallenge: get("code_challenge"),
      nonce: url.searchParams.get("nonce"),
    }
  }

  return {
    accounts,
    clients,
    returnAddresses,

    addAccount(provider: ProviderId, details: Partial<FakeAccount> = {}) {
      numbers += 1
      const account: FakeAccount = {
        id: String(numbers),
        name: null,
        email: null,
        emailVerified: true,
        ...details,
      }
      accounts[provider].push(account)
      return account
    },

    readRequest,

    /** Agrees to sign in with an account, and says where that person goes next. */
    agree(provider: ProviderId, address: string, account: FakeAccount) {
      const request = readRequest(provider, new URL(address))
      const { returnTo, state, codeChallenge, nonce } = request
      const code = newCode[provider]()
      grants.set(code, {
        provider,
        account,
        returnTo,
        codeChallenge,
        nonce,
        expiresAt: Date.now() + 10 * 60_000,
      })
      const back = new URL(returnTo)
      back.searchParams.set("code", code)
      back.searchParams.set("state", state)
      return back.href
    },

    /** Goes back without agreeing. */
    decline(provider: ProviderId, address: string) {
      const { returnTo, state } = readRequest(provider, new URL(address))
      const back = new URL(returnTo)
      back.searchParams.set("error", "access_denied")
      back.searchParams.set("state", state)
      return back.href
    },

    /** Uses up a code, once, for the app that started with the same verifier. */
    exchange(provider: ProviderId, params: URLSearchParams, refused: string) {
      const { clientId, clientSecret } = clients[provider]
      const wrongClient =
        params.get("client_id") !== clientId ||
        params.get("client_secret") !== clientSecret
      if (wrongClient) {
        throw new ProviderRefusal(
          provider === "google"
            ? "invalid_client"
            : "incorrect_client_credentials",
          "The client_id and/or client_secret passed are incorrect."
        )
      }
      const code = params.get("code") ?? ""
      const grant = grants.get(code)
      grants.delete(code)
      const challenge = createHash("sha256")
        .update(params.get("code_verifier") ?? "")
        .digest("base64url")
      if (
        grant?.provider !== provider ||
        grant.expiresAt <= Date.now() ||
        grant.codeChallenge !== challenge
      ) {
        throw new ProviderRefusal(refused, "The code is incorrect or expired.")
      }
      if (grant.returnTo !== params.get("redirect_uri")) {
        throw new ProviderRefusal(
          "redirect_uri_mismatch",
          "The redirect_uri must match the one the code was issued for."
        )
      }
      const accessToken = newToken()
      tokens.set(accessToken, grant.account)
      return { grant, accessToken }
    },

    findByToken: (token: string) => tokens.get(token),
  }
}

export type AccountStore = ReturnType<typeof createStore>

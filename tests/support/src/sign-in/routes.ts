import { ProviderRefusal, type AccountStore } from "./store.ts"

type Answer = { status: number; body: unknown }
type Request = {
  params: URLSearchParams
  headers: Record<string, string | string[] | undefined>
}

const part = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString("base64url")

/** Google's token endpoint, which says who the person is in an ID token. */
function googleToken(store: AccountStore, { params }: Request): Answer {
  try {
    if (params.get("grant_type") !== "authorization_code") {
      throw new ProviderRefusal("unsupported_grant_type", "Invalid grant_type")
    }
    const { grant, accessToken } = store.exchange(
      "google",
      params,
      "invalid_grant"
    )
    const { account, nonce } = grant
    const now = Math.floor(Date.now() / 1000)
    const claims = {
      iss: "https://accounts.google.com",
      aud: store.clients.google.clientId,
      azp: store.clients.google.clientId,
      sub: account.id,
      ...(account.email === null
        ? {}
        : { email: account.email, email_verified: account.emailVerified }),
      ...(account.name === null ? {} : { name: account.name }),
      ...(nonce === null ? {} : { nonce }),
      iat: now,
      exp: now + 3600,
    }
    return {
      status: 200,
      body: {
        access_token: accessToken,
        expires_in: 3599,
        scope: "openid email profile",
        token_type: "Bearer",
        id_token: [part({ alg: "RS256" }), part(claims), "standin"].join("."),
      },
    }
  } catch (error) {
    if (!(error instanceof ProviderRefusal)) throw error
    return {
      status: error.code === "invalid_client" ? 401 : 400,
      body: { error: error.code, error_description: error.message },
    }
  }
}

/** GitHub's token endpoint, which reports refusals with status 200. */
function githubToken(store: AccountStore, { params }: Request): Answer {
  try {
    const { accessToken } = store.exchange(
      "github",
      params,
      "bad_verification_code"
    )
    return {
      status: 200,
      body: {
        access_token: accessToken,
        scope: "user:email",
        token_type: "bearer",
      },
    }
  } catch (error) {
    if (!(error instanceof ProviderRefusal)) throw error
    return {
      status: 200,
      body: {
        error: error.code,
        error_description: error.message,
        error_uri: "https://docs.github.com",
      },
    }
  }
}

function githubAccount(store: AccountStore, { headers }: Request) {
  const token = /^Bearer (.+)$/.exec(headers.authorization?.toString() ?? "")
  return token ? store.findByToken(token[1] ?? "") : undefined
}

const badCredentials = { status: 401, body: { message: "Bad credentials" } }

function githubUser(store: AccountStore, request: Request): Answer {
  const account = githubAccount(store, request)
  if (!account) return badCredentials
  const { id, name } = account
  return { status: 200, body: { login: `user-${id}`, id: Number(id), name } }
}

function githubEmails(store: AccountStore, request: Request): Answer {
  const account = githubAccount(store, request)
  if (!account) return badCredentials
  const { id, email, emailVerified } = account
  const own = {
    email,
    primary: true,
    verified: emailVerified,
    visibility: "private",
  }
  // GitHub also lists the address it hands out in place of a private one.
  const handedOut = {
    email: `${id}+user-${id}@users.noreply.github.com`,
    primary: false,
    verified: true,
    visibility: null,
  }
  return { status: 200, body: email === null ? [] : [handedOut, own] }
}

/** The endpoints the app itself calls, by method and path. */
export const routes: Record<
  string,
  (store: AccountStore, request: Request) => Answer
> = {
  "POST /token": googleToken,
  "POST /login/oauth/access_token": githubToken,
  "GET /user": githubUser,
  "GET /user/emails": githubEmails,
}

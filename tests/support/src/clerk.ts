import { createHash, generateKeyPairSync, randomUUID, sign } from "node:crypto"
import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import { text } from "node:stream/consumers"

type Json = Record<string, unknown>

const encode = (value: Json) =>
  Buffer.from(JSON.stringify(value)).toString("base64url")

/** A key a service signs its tokens with. */
function createKey() {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
  })
  const kid = `ins_${randomUUID()}`
  return { kid, privateKey, jwk: publicKey.export({ format: "jwk" }) }
}
type Key = ReturnType<typeof createKey>

function signToken({ kid, privateKey }: Key, claims: Json, header: Json = {}) {
  const content = `${encode({ alg: "RS256", kid, typ: "JWT", ...header })}.${encode(claims)}`
  return `${content}.${sign("sha256", Buffer.from(content), privateKey).toString("base64url")}`
}

/**
 * A stand-in for a Clerk app, so tests need no account there and don't reach
 * the network. It publishes its keys, signs session tokens and answers for its
 * users as Clerk documents. Its tokens also do for any service with JWTs.
 */
export async function startClerk() {
  const host = "clerk.example.test"
  const issuer = `https://${host}`
  const secretKey = "sk_test_standin"
  const key = createKey()
  const users = new Map<string, Json>()
  const requests: string[] = []
  const client = {
    clientId: "standin-oauth-app",
    clientSecret: ["standin", "clerk", "secret"].join("-"),
  }
  /** People who agreed on Clerk's page, by the code they take back. */
  const grants = new Map<
    string,
    { sub: string; returnTo: string; challenge: string; nonce: string }
  >()
  const faults = {
    /** Takes the place of an answer, by the start of its path. */
    answers: {} as Record<string, { status: number; body: unknown }>,
    /** Claims that take the place of those in the next ID tokens. */
    idToken: {} as Json,
  }

  /** Agrees to sign in as someone, and says where the browser goes next. */
  function agree(address: string, sub: string) {
    const { searchParams } = new URL(address)
    const get = (name: string) => searchParams.get(name) ?? ""
    const problem =
      get("client_id") !== client.clientId ||
      get("response_type") !== "code" ||
      get("code_challenge_method") !== "S256" ||
      !get("scope").split(" ").includes("openid")
    if (problem) throw new Error("Clerk wouldn't show its page for this")
    const code = randomUUID()
    grants.set(code, {
      sub,
      returnTo: get("redirect_uri"),
      challenge: get("code_challenge"),
      nonce: get("nonce"),
    })
    const back = new URL(get("redirect_uri"))
    back.searchParams.set("code", code)
    back.searchParams.set("state", get("state"))
    return back.href
  }

  /** Exchanges a code, once, for an ID token. */
  function exchange(params: URLSearchParams) {
    if (
      params.get("client_id") !== client.clientId ||
      params.get("client_secret") !== client.clientSecret
    ) {
      return { status: 401, body: { error: "invalid_client" } }
    }
    const code = params.get("code") ?? ""
    const grant = grants.get(code)
    grants.delete(code)
    const challenge = createHash("sha256")
      .update(params.get("code_verifier") ?? "")
      .digest("base64url")
    const user = users.get(grant?.sub ?? "")
    if (
      !grant ||
      !user ||
      grant.challenge !== challenge ||
      grant.returnTo !== params.get("redirect_uri")
    ) {
      return { status: 400, body: { error: "invalid_grant" } }
    }
    const now = Math.floor(Date.now() / 1000)
    const claims = {
      iss: issuer,
      aud: client.clientId,
      sub: grant.sub,
      nonce: grant.nonce,
      iat: now,
      exp: now + 60,
      ...(user.claims as Json),
      ...faults.idToken,
    }
    return {
      status: 200,
      body: {
        access_token: "standin",
        token_type: "bearer",
        id_token: signToken(key, claims),
      },
    }
  }

  const server = createServer(async (request, response) => {
    const path = request.url ?? "/"
    requests.push(path)
    const send = (status: number, body: unknown) =>
      response
        .writeHead(status, { "content-type": "application/json" })
        .end(JSON.stringify(body))
    const fault = Object.entries(faults.answers).find(([start]) =>
      path.startsWith(start)
    )
    if (fault) return send(fault[1].status, fault[1].body)
    if (path === "/.well-known/jwks.json") {
      const { jwk, kid } = key
      return send(200, { keys: [{ ...jwk, kid, use: "sig", alg: "RS256" }] })
    }
    if (path.startsWith("/oauth/authorize")) {
      // Nobody is there to pick an account, so the newest one agrees.
      const newest = [...users.keys()].at(-1) ?? ""
      const location = agree(new URL(path, url).href, newest)
      return response.writeHead(303, { location }).end()
    }
    if (path === "/oauth/token") {
      const { status, body } = exchange(
        new URLSearchParams(await text(request))
      )
      return send(status, body)
    }
    if (request.headers.authorization !== `Bearer ${secretKey}`) {
      return send(401, { errors: [{ code: "authentication_invalid" }] })
    }
    const user = users.get(path.replace("/v1/users/", ""))
    if (user) return send(200, user)
    return send(404, { errors: [{ code: "resource_not_found" }] })
  })
  await new Promise<void>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve())
  )
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

  return {
    url,
    issuer,
    requests,
    faults,
    /** What clerk() takes to use the stand-in. */
    options: {
      publishableKey: `pk_test_${Buffer.from(`${host}$`).toString("base64")}`,
      secretKey,
      url,
    },
    /** What else it takes for a button. */
    client,
    /** Signs in on Clerk's page, and returns what the browser brings back. */
    agree(address: string, sub: string) {
      const { searchParams } = new URL(agree(address, sub))
      return {
        state: searchParams.get("state") ?? "",
        code: searchParams.get("code") ?? "",
      }
    },

    /** Adds someone who signed up at Clerk, and returns their ID. */
    addUser({
      email,
      verified = true,
      firstName = null,
      lastName = null,
    }: {
      email: string | null
      verified?: boolean
      firstName?: string | null
      lastName?: string | null
    }) {
      const id = `user_${randomUUID().replaceAll("-", "")}`
      const verification = { status: verified ? "verified" : "unverified" }
      users.set(id, {
        id,
        object: "user",
        first_name: firstName,
        last_name: lastName,
        // What an ID token says about the same person.
        claims: {
          ...(email === null ? {} : { email, email_verified: verified }),
          name: [firstName, lastName].filter(Boolean).join(" "),
        },
        primary_email_address_id: email && "idn_primary",
        email_addresses: email
          ? [
              // An older address that isn't the one they use.
              {
                id: "idn_old",
                email_address: `old-${email}`,
                verification: { status: "verified" },
              },
              { id: "idn_primary", email_address: email, verification },
            ]
          : [],
      })
      return id
    },
    removeUser: (id: string) => users.delete(id),

    /** A session token, with any claims or header of the test's own. */
    token(sub: string, claims: Json = {}, header?: Json) {
      const now = Math.floor(Date.now() / 1000)
      return signToken(
        key,
        {
          iss: issuer,
          sub,
          sid: "sess_standin",
          azp: "https://app.example.test",
          v: 2,
          iat: now,
          nbf: now - 10,
          exp: now + 60,
          ...claims,
        },
        header
      )
    },

    async close() {
      server.closeAllConnections()
      await new Promise((resolve) => server.close(resolve))
    },
  }
}

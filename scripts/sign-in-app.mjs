// Runs the sample app with a stand-in for Google's and GitHub's sign-in, and
// some made-up accounts there. Nothing leaves this computer.
import { randomUUID } from "node:crypto"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { DatabaseSync } from "node:sqlite"

import { startSignInProviders } from "../tests/support/src/sign-in/index.ts"
import { apiClient, startServer } from "./app-server.mjs"

export const people = {
  /** Runs the app, and signs in with a password at first. */
  admin: { email: "admin@example.test", password: randomUUID() },
  /** Has no account in the app yet. */
  maya: { email: "maya@example.test" },
}

/** Starts the app with its first admin, and accounts to pick at the stand-in. */
export async function startSignInApp({ port = 0, signUp = true } = {}) {
  const directory = mkdtempSync(join(tmpdir(), "def9-sign-in-"))
  const providers = await startSignInProviders()
  const google = providers.options("google")
  const github = providers.options("github")
  const token = randomUUID()
  const filename = join(directory, "app.sqlite")
  const server = await startServer({
    cwd: new URL("../apps/sample/", import.meta.url),
    token,
    env: {
      DEF9_PORT: String(port),
      DEF9_SQLITE_PATH: filename,
      DEF9_AUTH_ALLOW_SIGN_UP: String(signUp),
      DEF9_SAMPLE_SIGN_IN_URL: providers.url,
      DEF9_AUTH_GOOGLE_CLIENT_ID: google.clientId,
      DEF9_AUTH_GOOGLE_CLIENT_SECRET: google.clientSecret,
      DEF9_AUTH_GITHUB_CLIENT_ID: github.clientId,
      DEF9_AUTH_GITHUB_CLIENT_SECRET: github.clientSecret,
    },
  })
  const { base } = server
  const admin = apiClient(base)
  await admin("auth/setup", { ...people.admin, token })
  // What someone would register at Google and GitHub.
  providers.returnAddresses.add(`${base}/admin/auth/return`)
  providers.returnAddresses.add("http://localhost:5173/sign-in/return")
  for (const provider of ["google", "github"]) {
    providers.addAccount(provider, {
      name: "Sam Rivera",
      email: people.admin.email,
    })
    providers.addAccount(provider, { ...people.maya, name: "Maya Chen" })
  }
  return {
    base,
    providers,
    /** Creates an organization, and returns the address of its first owner's invite. */
    async inviteOwner(name) {
      const { ownerInvite } = await admin("organizations/all", { name })
      return `/admin/organizations/join?invite=${ownerInvite.token}`
    },
    /** Makes everyone's sign-in an hour older than it is. */
    ageSessions() {
      const database = new DatabaseSync(filename)
      const hourAgo = new Date(Date.now() - 3_600_000).toISOString()
      database.prepare("UPDATE auth__sessions SET createdAt = ?").run(hourAgo)
      database.close()
    },
    async close() {
      await server.close()
      await providers.close()
      rmSync(directory, { recursive: true, force: true })
    },
  }
}

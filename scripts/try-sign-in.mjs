// Runs the sample app with a stand-in for Google and GitHub, to click through
// signing in without an app there. Usage: node scripts/try-sign-in.mjs [port]
import { once } from "node:events"

import { people, startSignInApp } from "./sign-in-app.mjs"

const app = await startSignInApp({ port: Number(process.argv[2] ?? 39492) })
console.log(`
Sign-in is running with a stand-in for Google and GitHub.

  ${app.base}/admin

  ${people.admin.email} runs the app. Password: ${people.admin.password}
  ${people.maya.email} has no account until you continue as Maya Chen.

To try the app's own sign-in page, run this in another terminal and open
http://localhost:5173.

  DEF9_WEB_API_URL=${app.base} bun run dev --filter=@def9/web

Press Ctrl+C to stop. Everything in it is then gone.
`)
await Promise.race([once(process, "SIGINT"), once(process, "SIGTERM")])
await app.close()

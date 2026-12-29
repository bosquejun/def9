import { createApp } from "@def9/core/server"

import config from "./def9.config.ts"
import releases from "./modules/releases/index.ts"

// Next.js starts the app itself, so a script leaves that part out.
const app = createApp({ ...config, framework: undefined })
await app.start()
try {
  const { data } = await app.api(releases).asPublic().listReleases()
  if (data.length === 0) {
    const api = app.api(releases).asSystem("seed")
    await api.publishRelease({
      title: "Requests",
      notes: "Sign in and say what we should build next.",
    })
    await api.publishRelease({
      title: "A changelog",
      notes: "Every release is listed here, newest first.",
    })
  }
} finally {
  await app.close()
}

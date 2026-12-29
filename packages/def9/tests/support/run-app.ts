import { setTimeout as wait } from "node:timers/promises"

import { defineConfig } from "@def9/core"
import { createApp } from "@def9/core/server"

import { feedback, handlers } from "./feedback.ts"

const mode = process.argv[2]

// Keeps the process alive as a server's open port would, so only run() ends it.
setInterval(() => {}, 1000)

const app = createApp(
  defineConfig({
    modules: [feedback],
    framework: {
      create: () => ({
        mount() {},
        async start() {
          console.log("starting")
          if (mode === "slow") await wait(300)
          return "http://test"
        },
        close() {
          if (mode === "broken") throw new Error("Could not close")
          console.log("closed framework")
        },
      }),
    },
  }),
  handlers
)
await app.run()

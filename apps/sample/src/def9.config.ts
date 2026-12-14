import { fastify } from "@def9/fastify"
import { sqlite } from "@def9/sqlite"
import { defineConfig } from "def9"

import feedback from "./modules/feedback/index.js"

export default defineConfig({
  framework: fastify({ scalar: { title: "Def9 Sample API" } }),
  database: sqlite({
    filename: process.env.DEF9_SQLITE_PATH ?? ".data/feedback.sqlite",
  }),
  modules: [feedback],
})

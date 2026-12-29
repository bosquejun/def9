import admin from "@def9/admin"
import auth from "@def9/auth"
import { defineConfig } from "@def9/core"
import { nextjs } from "@def9/nextjs/config"
import { sqlite } from "@def9/sqlite"

import changelog from "./modules/changelog/index.ts"

export default defineConfig({
  framework: nextjs(),
  database: sqlite(),
  modules: [admin({ title: "Test admin" }), auth(), changelog()],
})

import admin from "@def9/admin"
import auth from "@def9/auth"
import { defineConfig } from "@def9/core"
import feedback from "@def9/feedback"
import { nextjs } from "@def9/nextjs/config"
import { sqlite } from "@def9/sqlite"

import releases from "./modules/releases/index.ts"

export default defineConfig({
  framework: nextjs(),
  database: sqlite(),
  modules: [admin({ title: "Next.js Sample" }), auth(), feedback(), releases()],
})

// TypeScript only emits the code, and the admin's bundler also needs its CSS.
import { copyFileSync } from "node:fs"

copyFileSync("src/app/styles.css", "dist/app/styles.css")

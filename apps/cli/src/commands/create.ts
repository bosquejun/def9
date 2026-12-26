import { mkdir, writeFile } from "node:fs/promises"
import { basename, resolve } from "node:path"
import { z } from "zod"

import { init } from "./init.ts"

const projectName = z
  .string()
  .regex(
    /^[a-z0-9][a-z0-9._-]*$/,
    "Use a lowercase package name for the project folder."
  )
  .max(214)

/** Where people say what they're building. Usage data never says who they are. */
const hello = "https://github.com/bosquejun/def9/discussions/5"

/** Refuse existing directories. An interrupted install can resume with init. */
export async function create(directory: string, version: string) {
  const root = resolve(directory)
  const name = projectName.parse(basename(root))
  const previous = process.cwd()
  await mkdir(root)
  try {
    process.chdir(root)
    await writeFile(
      "package.json",
      JSON.stringify({ name, private: true, type: "module" }, null, 2) + "\n",
      { flag: "wx" }
    )
    console.log("Created " + root)
    await init(version)
    console.log("When your app is running, say hello: " + hello)
  } finally {
    process.chdir(previous)
  }
}

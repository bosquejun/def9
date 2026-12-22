import { execFile } from "node:child_process"
import {
  chmod,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises"
import { tmpdir } from "node:os"
import { delimiter, join } from "node:path"
import type { TestContext } from "node:test"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"

import { addBatchFile } from "./terminal.ts"

const exec = promisify(execFile)
export const cli = fileURLToPath(new URL("../../bin/def9.mjs", import.meta.url))

/**
 * A project whose package managers record what they were asked to install.
 * npm has the version in RELEASE.
 */
export async function setUp(t: TestContext, packageJson: object) {
  const root = await mkdtemp(join(tmpdir(), "def9 init "))
  t.after(() => rm(root, { recursive: true, force: true }))
  const project = join(root, "project")
  const bin = join(root, "bin")
  const log = join(root, "installs.log")
  await mkdir(join(project, ".git"), { recursive: true })
  await mkdir(bin)
  for (const manager of ["npm", "pnpm", "yarn", "bun"]) {
    await writeFile(
      join(bin, manager),
      `#!${process.execPath}
const fs = require("node:fs")
const [command, ...args] = process.argv.slice(2)
fs.appendFileSync(${JSON.stringify(log)}, ["${manager}", command, ...args].join(" ") + "\\n")
if (process.env.FAIL_INSTALL) process.exit(1)
if (command === "view") {
  console.log(JSON.stringify(process.env.RELEASE))
  process.exit()
}
const manifest = JSON.parse(fs.readFileSync("package.json", "utf8"))
const key = args.includes("-D") ? "devDependencies" : "dependencies"
for (const spec of args.filter((arg) => arg !== "-D")) {
  const at = spec.lastIndexOf("@")
  manifest[key] = { ...manifest[key], [spec.slice(0, at)]: spec.slice(at + 1) }
}
fs.writeFileSync("package.json", JSON.stringify(manifest, null, 2) + "\\n")
`
    )
    await chmod(join(bin, manager), 0o755)
    await addBatchFile(join(bin, manager))
  }
  const path = (name: string) => join(project, name)
  await writeFile(path("package.json"), JSON.stringify(packageJson, null, 2))
  return {
    project,
    path,
    read: (name: string) => readFile(path(name), "utf8"),
    installs: async () =>
      (await readFile(log, "utf8").catch(() => "")).split("\n").filter(Boolean),
    run: (env: NodeJS.ProcessEnv = {}, args = ["init"]) =>
      exec(process.execPath, [cli, ...args], {
        cwd: project,
        env: {
          ...process.env,
          npm_config_user_agent: undefined,
          PATH: `${bin}${delimiter}${process.env.PATH}`,
          ...env,
        },
      }),
  }
}

import { existsSync } from "node:fs"
import { readFile } from "node:fs/promises"

import { writeAgentFiles } from "../init/agents.ts"
import {
  configPath,
  createConfig,
  createTsconfig,
  ignoreFiles,
} from "../init/files.ts"
import {
  addScripts,
  findPackageManager,
  readPackage,
  runDef9,
  type PackageManager,
} from "../init/project.ts"
import { commandHeading, status } from "../progress.ts"
import { startChild } from "./child-process.ts"

export async function install(
  manager: PackageManager,
  packages: string[],
  dev: boolean
) {
  if (!packages.length) return
  const args = [
    manager === "npm" ? "install" : "add",
    ...(dev ? ["-D"] : []),
    ...packages,
  ]
  status(`Running ${manager} ${args.join(" ")}`)
  const { code } = await startChild(manager, args, {
    shell: process.platform === "win32",
  }).exited
  if (code !== 0) {
    throw new Error(
      `${manager} could not install the packages. No Def9 files were written. Fix the problem above and retry the command.`
    )
  }
}

/** Adds Def9 with the auth module to the project in the working directory. */
export async function init(version: string) {
  commandHeading("Init", "Add Def9 to this project")
  const project = await readPackage()
  if (!project) {
    throw new Error(
      "Run def9 init from a project's root, next to its package.json."
    )
  }
  if (project.data.type !== "module") {
    throw new Error(
      'Def9 apps are ES modules. Set "type": "module" in package.json, then run def9 init again.'
    )
  }

  const hasConfig = existsSync(configPath)
  const present = {
    ...project.data.dependencies,
    ...project.data.devDependencies,
  }
  const missing = (packages: Record<string, string>) =>
    Object.entries(packages)
      .filter(([name]) => !(name in present))
      .map(([name, range]) => `${name}@${range}`)
  const manager = await findPackageManager()
  await install(
    manager,
    missing({
      "@def9/auth": version,
      "@def9/core": version,
      // An existing config has already chosen its own framework and database.
      ...(hasConfig
        ? {}
        : {
            "@def9/fastify": version,
            "@def9/sqlite": version,
            fastify: "5",
            zod: "4",
          }),
    }),
    false
  )
  await install(
    manager,
    missing({ "@def9/cli": version, "@types/node": "24", typescript: "6" }),
    true
  )

  if (hasConfig) {
    status(`Kept ${configPath}`, "done")
    if (!(await readFile(configPath, "utf8")).includes("@def9/auth")) {
      status(
        `${configPath} doesn't install auth. Add import auth from "@def9/auth" and put auth() in modules.`,
        "warning"
      )
    }
  } else {
    await createConfig()
    status(`Created ${configPath}`, "done")
  }

  if (!project.data.scripts?.["build:source"]) {
    const { path, created } = await createTsconfig()
    if (created) status(`Created ${path}`, "done")
    await addScripts({ "build:source": `tsc -p ${path}` })
  }
  const scripts = {
    dev: "def9 develop",
    build: "def9 build",
    start: "node --env-file-if-exists=.env dist/server.js",
  }
  await addScripts(scripts)
  const current = (await readPackage())?.data.scripts ?? {}
  for (const [name, command] of Object.entries(scripts)) {
    if (current[name] !== command)
      status(`Kept your ${name} script. Def9's is: ${command}`, "warning")
  }
  const ignored = await ignoreFiles()
  if (ignored.length)
    status(`Added ${ignored.join(", ")} to .gitignore`, "done")
  await writeAgentFiles(manager)

  const develop =
    current.dev === scripts.dev
      ? `${manager} run dev`
      : `${runDef9(manager)} develop`
  process.stdout.write(
    `\nStart the API with ${develop}. The first start logs how to create the system admin.\n`
  )
}

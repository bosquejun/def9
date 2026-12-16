import { Command, CommanderError } from "commander"

import { ansiBanner, wantsBanner, wantsBannerStyle } from "./banner.ts"
import { status } from "./progress.ts"

const commands = [
  {
    name: "develop",
    description: "Start the API and refresh it when the app changes",
    async run() {
      const { develop } = await import("./commands/develop.ts")
      await develop()
    },
  },
  {
    name: "build",
    description: "Compile the app and prepare its production server entry",
    async run() {
      const { build } = await import("./build.ts")
      await build()
    },
  },
  {
    name: "migrate",
    description: "Apply pending migrations without starting the app",
    async run() {
      const { migrate } = await import("./commands/migrate.ts")
      await migrate()
    },
  },
  {
    name: "init",
    description: "Add Def9 and the auth module to an existing project",
    async run(version: string) {
      const { init } = await import("./commands/init.ts")
      await init(version)
    },
  },
]

export async function run(argv: string[], version: string) {
  let bannerShown = false
  function showBanner() {
    if (bannerShown || !wantsBanner()) return
    bannerShown = true
    process.stdout.write(
      `\n${ansiBanner(version, process.stdout.columns, wantsBannerStyle())}\n\n`
    )
  }

  const program = new Command()
    .name("def9")
    .description("Command-line tools for Def9 apps")
    .version(version)
    .exitOverride()
    .configureHelp({
      styleTitle(title) {
        return wantsBannerStyle() ? `\u001b[1m${title}\u001b[22m` : title
      },
    })
    .configureOutput({
      writeOut(text) {
        showBanner()
        process.stdout.write(text)
      },
      writeErr(text) {
        showBanner()
        process.stderr.write(text)
      },
    })

  const interactive = process.stdin.isTTY && process.stdout.isTTY

  async function openMenu() {
    if (!interactive) {
      throw new Error(
        "The interactive menu requires a terminal. Run def9 --help for commands."
      )
    }
    const { selectCommand } = await import("./tui.tsx")
    bannerShown = true
    const command = await selectCommand(commands, version)
    if (command) {
      process.stdout.write("\n")
      await command.run(version)
    }
  }

  for (const command of commands) {
    program
      .command(command.name)
      .description(command.description)
      .action(async () => {
        showBanner()
        await command.run(version)
      })
  }
  const migrate = program.commands.find(
    (command) => command.name() === "migrate"
  )
  migrate
    ?.command("status")
    .description(
      "List pending migrations and unexpected database changes, and exit with 1 if there are any"
    )
    .action(async () => {
      showBanner()
      const { migrateStatus } = await import("./commands/migrate.ts")
      await migrateStatus()
    })
  const collect = (value: string, values: string[]) => [...values, value]
  migrate
    ?.command("new")
    .description("Write a migration for what changed in the app's models")
    .argument("<name>", "what it does, such as add_status")
    .option(
      "--rename <table.column=name>",
      "rename a column and keep its data",
      collect,
      []
    )
    .option(
      "--drop <table.column>",
      "remove a column and its data",
      collect,
      []
    )
    .action(
      async (name: string, edits: { rename: string[]; drop: string[] }) => {
        showBanner()
        const { migrateNew } = await import("./commands/migrate.ts")
        await migrateNew(name, edits)
      }
    )
  program
    .command("tui")
    .description("Open the interactive command menu")
    .action(openMenu)
  try {
    if (argv.length === 0) {
      if (interactive) await openMenu()
      else program.outputHelp()
      return
    }
    await program.parseAsync(argv, { from: "user" })
  } catch (error) {
    if (error instanceof CommanderError) {
      process.exitCode = error.exitCode
    } else {
      showBanner()
      status(
        error instanceof Error ? error.message : String(error),
        "error",
        process.stderr
      )
      process.exitCode = 1
    }
  }
}

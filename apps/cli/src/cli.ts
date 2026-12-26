import { Command, CommanderError } from "commander"

import { ansiBanner, wantsBanner, wantsBannerStyle } from "./banner.ts"
import { status } from "./progress.ts"
import { trackCommands } from "./usage.ts"

const commands = [
  {
    name: "check",
    description:
      "Compile and validate the app configuration without starting the server",
    async run(version: string) {
      const { inspect } = await import("./commands/inspect.ts")
      await inspect("check", version)
    },
  },
  {
    name: "describe",
    description: "Compile and print installed modules and operations as JSON",
    async run(version: string) {
      const { inspect } = await import("./commands/inspect.ts")
      await inspect("describe", version)
    },
  },
  {
    name: "develop",
    description: "Start the API and refresh it when the app changes",
    async run(version: string) {
      const { develop } = await import("./commands/develop.ts")
      await develop(version)
    },
  },
  {
    name: "build",
    description: "Compile the app and prepare its production server entry",
    async run(version: string) {
      const { build } = await import("./build.ts")
      await build(version)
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

/** Build the same command tree for execution and the docs reference. */
export function createProgram(
  argv: string[],
  version: string,
  onMenuCommand: (name: string) => Promise<void> = async () => {}
) {
  let bannerShown = argv[0] === "describe"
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
      await onMenuCommand(command.name)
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
  program
    .command("add")
    .description("Install and register one of Def9's modules")
    .argument("<module>", "auth, organizations, billing, plan-limits or admin")
    .action(async (name: string) => {
      const { add } = await import("./commands/add.ts")
      await add(name, version)
    })
  program
    .command("upgrade")
    .description("Move every Def9 package in the app to one version")
    .argument("[version]", "version or npm tag to move to", "latest")
    .action(async (target: string) => {
      showBanner()
      const { upgrade } = await import("./commands/upgrade.ts")
      await upgrade(target)
    })
  program
    .command("create")
    .description("Initialize a new Def9 app in a new directory")
    .argument("<directory>", "new project directory")
    .action(async (directory: string) => {
      const { create } = await import("./commands/create.ts")
      await create(directory, version)
    })
  const uiCommand = program
    .command("ui")
    .description("Copy and review editable React screens")
  for (const [action, description] of [
    ["add", "Copy a UI block or template into your app"],
    ["diff", "Compare local files with the bundled UI source"],
    ["update", "Update unedited UI files from this release"],
  ] as const) {
    uiCommand
      .command(action)
      .description(description)
      .argument("<item>", "block or template name")
      .option("--ui-alias <prefix>", "override the component import prefix")
      .action(async (name: string, options: { uiAlias?: string }) => {
        const { ui } = await import("./commands/ui.ts")
        await ui(action, name, version, options.uiAlias)
      })
  }
  for (const action of ["generate", "eject"] as const) {
    uiCommand
      .command(action)
      .description(
        action === "generate"
          ? "Write editable CRUD source without changing routes"
          : "Replace generated routes with editable source"
      )
      .argument("<module>", "local module directory name")
      .option("--resource <name>", "resource name in the contract")
      .option("--page <page>", "list, create or detail")
      .action(
        async (
          module: string,
          options: { resource?: string; page?: string }
        ) => {
          const { writeScreens } = await import("./commands/screens.ts")
          await writeScreens(module, options, action === "eject")
        }
      )
  }
  uiCommand
    .command("check")
    .description(
      "Check snapshots of editable screens against the current contracts"
    )
    .action(async () => {
      const { checkScreens } = await import("./commands/screens.ts")
      await checkScreens()
    })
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
  const telemetryCommand = program
    .command("telemetry")
    .description("See or change whether Def9 collects anonymous usage data")
  for (const [action, description] of [
    ["status", "Say whether usage data is on"],
    ["enable", "Turn usage data on for this computer"],
    ["disable", "Turn usage data off for this computer"],
  ] as const) {
    telemetryCommand
      .command(action, { isDefault: action === "status" })
      .description(description)
      .action(async () => {
        const { telemetry } = await import("./commands/telemetry.ts")
        telemetry(action)
      })
  }
  program
    .command("tui")
    .description("Open the interactive command menu")
    .action(openMenu)
  return { program, interactive, openMenu, showBanner }
}

export async function run(argv: string[], version: string) {
  const { program, interactive, openMenu, showBanner } = createProgram(
    argv,
    version,
    (name) => usage.start(name)
  )
  const usage = trackCommands(program)
  try {
    if (argv.length === 0) {
      if (interactive) await openMenu()
      else program.outputHelp()
    } else {
      await program.parseAsync(argv, { from: "user" })
    }
    await usage.finish()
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
    await usage.finish(true)
  }
}

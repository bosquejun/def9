import { reportApp } from "@def9/telemetry"

import { unwrapModule, type AppConfig } from "../app/config.ts"
import type { Logger } from "../app/logger.ts"
import { loadAdminApp } from "./admin/app.ts"
import { moduleServices } from "./assemble.ts"
import type { ModuleRunner } from "./runner.ts"

/** Starts reporting usage data, as the app's admin decided when it has one. */
export async function startUsage(
  config: AppConfig,
  root: string,
  runners: readonly ModuleRunner[],
  logger: Logger
) {
  // A choice made in the admin still counts after the admin is turned off.
  const admin = await loadAdminApp(config)
  const runner = runners.find(({ id }) => id === admin?.module.id)
  const { usageReporter } = admin?.app ?? {}
  return reportApp({
    root,
    moduleIds: config.modules.map((entry) => unwrapModule(entry).id),
    write: (text) => logger.info(text),
    readReporter:
      runner && usageReporter
        ? async () => usageReporter(moduleServices(runner))
        : undefined,
  })
}

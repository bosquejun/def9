// Runs in a process of its own. Places an order, and stops the process at the
// given moment of the handler, the way a crash or a full machine would.
import { startOrders } from "./orders.ts"

const [directory, moment] = process.argv.slice(2)
const { send } = await startOrders(directory, (reached) => {
  if (reached === moment) process.kill(process.pid, "SIGKILL")
})
await send("stopped")
throw new Error(`The handler never reached "${moment}"`)

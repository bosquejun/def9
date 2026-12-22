import config from "./def9.config.ts"
import { addDemoFeedback } from "./demo.ts"

if (!config.database) throw new Error("The config has no database")
await addDemoFeedback(config.database)

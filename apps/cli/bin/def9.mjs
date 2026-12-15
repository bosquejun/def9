#!/usr/bin/env node

import { run } from "../dist/cli.js"
import metadata from "../package.json" with { type: "json" }

await run(process.argv.slice(2), metadata.version)

import { createClient } from "@def9/client"

import { waitlist } from "./waitlist.ts"

const api = createClient({ modules: { waitlist } })

await api.waitlist.join({ email: "ada@example.com" })

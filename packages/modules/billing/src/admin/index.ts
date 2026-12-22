import { defineAdmin } from "@def9/admin-kit"

import { contract } from "../contract.ts"

const admin = defineAdmin(contract, {})

export default admin

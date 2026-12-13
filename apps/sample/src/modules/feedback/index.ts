import { defineModule } from "def9"

import { contract } from "./contract.js"

export default defineModule({
  id: "feedback",
  identity: {
    plural: 'feedbacks',
    singular: 'feedback'
  },
  contract,
})

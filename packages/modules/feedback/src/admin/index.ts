import { defineAdmin } from "@def9/admin-kit"
import { Message01Icon } from "@hugeicons/core-free-icons"

import { contract } from "../contract.ts"
import { TopFeedback } from "./top-feedback.tsx"

const feedbackAdmin = defineAdmin(contract, {
  nav: { label: "Feedback", icon: Message01Icon, group: "Product" },
  pages: {
    "/": () => import("./list.tsx"),
    "/$id": () => import("./detail.tsx"),
  },
  widgets: [{ slot: "home", component: TopFeedback }],
})

export default feedbackAdmin

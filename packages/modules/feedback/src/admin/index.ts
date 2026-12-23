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
  search: {
    records: [
      {
        label: "Feedback",
        operation: "listTopFeedbacks",
        icon: Message01Icon,
        row: (item: { id: string; title: string; votes: number }) => ({
          title: item.title,
          detail: `${item.votes} ${item.votes === 1 ? "vote" : "votes"}`,
          to: "/$id",
          params: { id: item.id },
        }),
      },
    ],
  },
  widgets: [{ slot: "home", component: TopFeedback }],
})

export default feedbackAdmin

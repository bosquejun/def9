import { definePlans } from "@def9/billing"

// Each person has a plan of their own. Nobody can pay until there's a Stripe
// key and prices with these names.
export const plans = definePlans([
  {
    id: "free",
    name: "Free",
    description: "For following along",
    features: ["Suggest and browse feedback"],
  },
  {
    id: "supporter",
    name: "Supporter",
    description: "For people who want more say",
    features: ["Everything in Free", "Priority help"],
    trialDays: 14,
    prices: { month: "supporter_monthly", year: "supporter_yearly" },
  },
])

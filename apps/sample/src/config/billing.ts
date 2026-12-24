import billing, { definePlans } from "@def9/billing"
import { bind, on } from "@def9/core"
import organizations from "@def9/organizations"

// Nobody can pay until there's a Stripe key and prices with these names.
export const plans = definePlans([
  {
    id: "free",
    name: "Free",
    description: "For trying things out",
    features: ["1 feedback board", "Unlimited votes"],
  },
  {
    id: "pro",
    name: "Pro",
    description: "For one busy team",
    features: ["10 feedback boards", "Priority help"],
    trialDays: 14,
    prices: { month: "pro_monthly", year: "pro_yearly" },
  },
  {
    id: "team",
    name: "Team",
    description: "For several teams that share their work",
    features: ["Unlimited feedback boards", "Single sign-on"],
    prices: { month: "team_monthly", year: "team_yearly" },
  },
])

// Receipts and invoices are for the organization, not for who pays.
export const billingCustomer = bind(
  billing.contract.extensionPoints.resolveCustomer,
  async ({ user }, { api }) => {
    const { data } = await api(organizations).getOrganization({})
    return { name: data.name, email: user.email }
  }
)

export const cancelRemovedOrganization = on(
  organizations.contract.events.organizationRemoved,
  {
    name: "cancelRemovedOrganization",
    run: async ({ id }, { api }) => {
      await api(billing).cancelCustomer({ id, when: "now" })
    },
  }
)

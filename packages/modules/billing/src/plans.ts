import { z } from "zod"

/** How often a subscription is paid. */
export const intervals = ["month", "year"] as const
export type Interval = (typeof intervals)[number]

const text = (max: number) => z.string().trim().min(1).max(max)

const priceReference = text(200).describe(
  "What the provider calls the price. For Stripe that's a lookup key, or a price ID such as price_1Nx…. A lookup key can name a test price and a live one, so the config stays the same for both."
)

const limitName = z
  .string()
  .regex(/^[a-z][A-Za-z0-9]*$/, "Name limits in camelCase, such as projects")

const planSchema = z
  .strictObject({
    id: z
      .string()
      .regex(
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        "Expected a plan ID in lowercase, such as pro"
      )
      .max(50)
      .describe("Names the plan in the API and in your code. Keep it stable."),
    name: text(50).describe("What people see, such as Pro."),
    description: text(200).optional().describe("Who the plan is for."),
    features: z
      .array(text(100))
      .max(20)
      .default([])
      .describe("What people get, one short line each."),
    limits: z
      .record(limitName, z.int().min(0).nullable())
      .default({})
      .describe(
        "How much the plan includes, such as { projects: 3 }. Null means no limit. Every plan lists the same names."
      ),
    prices: z
      .strictObject({
        month: priceReference.optional(),
        year: priceReference.optional(),
      })
      .refine(
        ({ month, year }) => month !== undefined || year !== undefined,
        "Give a price for a month, a year or both. Leave prices out for the free plan."
      )
      .optional()
      .describe(
        "The plan's prices at the provider. The one plan without prices is what everyone else is on."
      ),
    trialDays: z
      .int()
      .min(1)
      .max(365)
      .optional()
      .describe("Free days before the first payment, once per customer."),
  })
  .refine(({ prices, trialDays }) => prices || !trialDays, {
    path: ["trialDays"],
    message: "Only a plan with prices can have a trial",
  })

type PlanInput = z.output<typeof planSchema>

/** Every mistake that only shows when the plans are compared. */
function planIssues(plans: readonly PlanInput[]) {
  const issues: { path: (string | number)[]; message: string }[] = []
  const ids = new Set<string>()
  const prices = new Map<string, string>()
  const limits = new Set(plans.flatMap(({ limits }) => Object.keys(limits)))
  let free: string | undefined
  for (const [index, plan] of plans.entries()) {
    if (ids.has(plan.id)) {
      issues.push({ path: [index, "id"], message: `Two plans use ${plan.id}` })
    }
    ids.add(plan.id)
    if (!plan.prices) {
      if (free !== undefined) {
        issues.push({
          path: [index, "prices"],
          message: `${free} and ${plan.id} both have no prices. Only one plan can be free.`,
        })
      }
      free ??= plan.id
    }
    for (const interval of intervals) {
      const reference = plan.prices?.[interval]
      if (!reference) continue
      const other = prices.get(reference)
      if (other) {
        issues.push({
          path: [index, "prices", interval],
          message: `${other} already uses the price ${reference}`,
        })
      }
      prices.set(reference, plan.id)
    }
    for (const name of limits) {
      if (Object.hasOwn(plan.limits, name)) continue
      issues.push({
        path: [index, "limits"],
        message: `Set the limit ${name} here too, since another plan has it. Null means no limit.`,
      })
    }
  }
  return issues
}

export const plansSchema = z
  .array(planSchema)
  .min(1, "List at least one plan")
  .superRefine((plans, context) => {
    for (const issue of planIssues(plans)) {
      context.addIssue({ code: "custom", ...issue })
    }
  })

export type Plan = Readonly<z.output<typeof plansSchema>[number]>

/**
 * Your plans, checked where you write them, so they can live in a file of their
 * own. Pass the result to `billing({ plans })`.
 */
export function definePlans(
  plans: z.input<typeof plansSchema>
): z.output<typeof plansSchema> {
  return plansSchema.parse(plans)
}

/** Whether a subscription is good for its plan. A late payment gets some time. */
export const givesPlan = (status: string) =>
  status === "trialing" || status === "active" || status === "past_due"

/** The plan someone is on without paying, if the app has one. */
export function freePlan(plans: readonly Plan[]) {
  return plans.find(({ prices }) => !prices)
}

/** A plan's limits, or nothing at all for someone who has no plan. */
export function limitsOf(plans: readonly Plan[], plan: Plan | undefined) {
  if (plan) return plan.limits
  const names = plans.flatMap(({ limits }) => Object.keys(limits))
  return Object.fromEntries(names.map((name) => [name, 0]))
}

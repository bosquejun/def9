import { useEffect } from "react"
import type { z } from "zod"
import { Button } from "@def9/ui/components/button"
import { Icon } from "@def9/ui/components/icon"
import { Logo } from "@def9/ui/components/logo"
import {
  AlertCircleIcon,
  ArrowRight02Icon,
  CancelCircleIcon,
  Clock01Icon,
  ComputerTerminal01Icon,
  CreditCardIcon,
  Loading03Icon,
  RefreshIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons"
import { formatMoney } from "../src/client/money.ts"
import { workspaceLink, type Snapshot } from "../src/client/return.ts"
import type { settingsSchema } from "../src/pages.ts"

const screens = {
  checking: [
    Loading03Icon,
    "Checking your payment",
    "Please wait while we confirm the result.",
  ],
  terminal: [
    ComputerTerminal01Icon,
    "Return to your terminal",
    "Your test script checks the subscription separately. You can close this tab.",
  ],
  paid: [
    Tick02Icon,
    "Payment successful",
    "Your payment went through. You can close this page or continue to the app.",
  ],
  failed: [
    CancelCircleIcon,
    "Payment failed",
    "The payment didn’t go through. Check your payment method before trying again.",
  ],
  trial: [Tick02Icon, "Your trial has started", "Your plan is ready to use."],
  complete: [Tick02Icon, "Checkout complete", "Your checkout was confirmed."],
  active: [
    Tick02Icon,
    "Subscription confirmed",
    "Your subscription is active.",
  ],
  changed: [Tick02Icon, "Plan change confirmed", "Your new plan is active."],
  neutral: [
    CreditCardIcon,
    "No payment to confirm",
    "Continue to the app to check your latest payment status.",
  ],
  canceled: [
    CancelCircleIcon,
    "Checkout canceled",
    "You can return to the app and try again when you’re ready.",
  ],
  pending: [
    Clock01Icon,
    "Payment confirmation pending",
    "Check again in a moment before starting another checkout.",
  ],
  error: [
    AlertCircleIcon,
    "We couldn’t confirm your payment",
    "Your payment may still have gone through. Check again before starting another checkout.",
  ],
  due: [
    AlertCircleIcon,
    "Payment needs attention",
    "An invoice is still outstanding. Review your payment method.",
  ],
  signedOut: [
    CreditCardIcon,
    "Sign in to confirm your payment",
    "Continue to the app and sign in with the account you used for checkout.",
  ],
  forbidden: [
    CreditCardIcon,
    "Unable to verify this payment",
    "Ask the account owner to check the payment status.",
  ],
  updated: [
    Tick02Icon,
    "Billing session closed",
    "You can now return to the app.",
  ],
} as const
export type State = keyof typeof screens
type Props = {
  state: State
  settings: z.output<typeof settingsSchema>
  account?: Snapshot
  retry: () => void
  portal: () => void
}

export function Screen({ state, settings, account, retry, portal }: Props) {
  const { title: name, branding } = settings.appearance
  const [icon, title, description] = screens[state]
  useEffect(() => {
    document.title = title + " · " + name
  }, [title, name])
  useEffect(() => {
    const system = window.matchMedia("(prefers-color-scheme: dark)")
    const apply = () => {
      let theme = null
      try {
        theme = localStorage.getItem("def9-admin-theme")
      } catch {
        /* Default to dark. */
      }
      document.documentElement.classList.toggle(
        "dark",
        theme === "system" ? system.matches : theme !== "light"
      )
    }
    apply()
    system.addEventListener("change", apply)
    window.addEventListener("storage", apply)
    return () => {
      system.removeEventListener("change", apply)
      window.removeEventListener("storage", apply)
    }
  }, [])
  const retryable = state === "pending" || state === "error"
  const update =
    (state === "due" || state === "failed") &&
    account?.canManage &&
    account.payment
  const success = ["active", "trial", "changed", "paid", "complete"].includes(
    state
  )
  const workspace = workspaceLink(account, settings.organizationContinueTo)
  const sub = account?.subscription
  const end = state === "trial" && sub?.trialEndsAt
  return (
    <main className="billing-blueprint grid min-h-dvh place-items-center p-space-large text-foreground">
      <section className="w-full max-w-md min-w-0">
        <header className="mb-space-large flex items-center justify-between gap-space-medium">
          {branding?.logo ? (
            <>
              <img
                className={`h-8 max-w-full min-w-0 object-contain ${branding.logoDark ? "dark:hidden" : ""}`}
                src={branding.logo}
                alt={name}
              />
              {branding.logoDark && (
                <img
                  className="hidden h-8 max-w-full min-w-0 object-contain dark:block"
                  src={branding.logoDark}
                  alt={name}
                />
              )}
            </>
          ) : name === "Def9" ? (
            <Logo className="h-7" />
          ) : (
            <strong className="truncate">{name}</strong>
          )}
          {(account?.testMode || state === "terminal") && (
            <span className="shrink-0 rounded-sm border bg-card px-space-small py-space-xsmall font-mono text-xs text-muted-foreground">
              Test mode
            </span>
          )}
        </header>
        <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
          <div className="relative grid h-44 place-items-center overflow-hidden border-b bg-surface-inset">
            <svg
              aria-hidden="true"
              className="absolute h-40 w-80 text-muted-foreground"
              viewBox="0 0 320 160"
              fill="none"
              stroke="currentColor"
            >
              <path opacity=".3" strokeDasharray="3 5" d="M0 80H320" />
              <g strokeLinecap="round" opacity=".65">
                <path d="M80 45h12m-6-6v12m144 52h10m-5-5v10M72 107h6m-3-3v6m159-72h6m-3-3v6" />
              </g>
              <path
                className="fill-card stroke-border"
                d="M121 24h78v107l-10-6-10 6-10-6-10 6-10-6-10 6-10-6-8 6Z"
              />
              <path opacity=".55" d="M137 93h46m-46 8h29" />
            </svg>
            <div className="relative -translate-y-4">
              <Icon
                icon={icon}
                className={`size-8 ${state === "checking" ? "text-primary motion-safe:animate-spin" : success ? "text-success" : state === "failed" ? "text-error" : state === "error" || state === "due" ? "text-warning" : "text-primary"}`}
              />
            </div>
          </div>
          <div className="grid gap-space-xlarge p-space-large sm:p-space-xxlarge">
            <div
              aria-live="polite"
              aria-atomic="true"
              className="grid gap-space-small text-center"
            >
              <h1 className="text-2xl font-semibold tracking-tight text-balance">
                {title}
              </h1>
              <p className="text-sm leading-relaxed text-pretty text-muted-foreground">
                {workspace?.name && (
                  <strong className="block wrap-anywhere text-foreground">
                    {workspace.name}
                  </strong>
                )}
                {description}
                {end &&
                  " Your trial ends on " +
                    new Date(end).toLocaleDateString(undefined, {
                      dateStyle: "medium",
                    }) +
                    "."}
                {update &&
                  " Amount due: " +
                    formatMoney({
                      amount: update.amountDue,
                      currency: update.currency,
                    }) +
                    "."}
              </p>
            </div>
            {state !== "terminal" && state !== "checking" && (
              <div className="grid gap-space-small">
                {(retryable || update) && (
                  <Button size="lg" onClick={update ? portal : retry}>
                    {update ? "Update payment method" : "Check again"}
                    <Icon icon={update ? CreditCardIcon : RefreshIcon} />
                  </Button>
                )}
                <Button
                  size="lg"
                  variant={retryable || update ? "ghost" : "default"}
                  onClick={() =>
                    location.assign(workspace?.href ?? settings.continueTo)
                  }
                >
                  {workspace?.href ? (
                    <span className="truncate">
                      Continue to {workspace.name || "workspace"}
                    </span>
                  ) : (
                    "Continue"
                  )}
                  <Icon icon={ArrowRight02Icon} />
                </Button>
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  )
}

// Uses billing's screens with only a keyboard, as a customer and as the people
// who run the app. A stand-in for Stripe serves the payment pages in between.
import assert from "node:assert/strict"
import { setTimeout as delay } from "node:timers/promises"

import { signIn } from "./app-server.mjs"
import { people, startBillingApp } from "./billing-app.mjs"
import { openChrome } from "./chrome.mjs"

const says = (page, text) =>
  page.until(`"${text}"`, () =>
    page.run((text) => document.body.innerText.includes(text), text)
  )
const silent = (page, text) =>
  page.until(`"${text}" to go`, () =>
    page.run((text) => !document.body.innerText.includes(text), text)
  )

/** Waits for a page's data, since its heading can show before that. */
const loaded = (page) =>
  page.until("the page to load", () =>
    page.run(() => !document.querySelector("main [role=status]"))
  )

/** Presses a button on one of the stand-in's pages. */
async function onStripe(page, heading, button) {
  await says(page, heading)
  await page.tabTo(`button "${button}"`)
  await page.press("Enter")
}

async function press(page, control) {
  await page.tabTo(control)
  await page.press("Enter")
}

/** Nothing may stick out at the side, or need scrolling to reach. */
async function fits(page, where) {
  const outside = await page.run(() =>
    [...document.querySelectorAll("main, main *")]
      .filter((element) => {
        if (element.closest(".sr-only")) return false
        const { width, right } = element.getBoundingClientRect()
        const scrolls =
          getComputedStyle(element).overflowX === "auto" &&
          element.scrollWidth > element.clientWidth + 1
        return scrolls || (width > 0 && right > innerWidth + 1)
      })
      .map(({ localName, textContent }) => [
        localName,
        textContent.slice(0, 60),
      ])
  )
  assert.deepEqual(outside, [], `${where} doesn't fit`)
}

/** Opens a dialog from the focused button, checks the safe choice, confirms. */
async function confirm(page, keep, label) {
  await page.lands(`button "${keep}"`)
  await page.press("Tab")
  await page.lands(`button "${label}"`)
  await page.press("Enter")
}

const settings = (organization) => `/admin/o/${organization}/settings/billing`

const customerTasks = {
  async "start a trial"(page, { fresh }) {
    await page.go(settings(fresh))
    await press(page, 'button "Start trial of Pro"')
    // Someone who turns back is where they were, and nothing changed.
    await onStripe(page, "Stand-in payment page", "Back")
    await says(page, "There’s nothing to pay.")
    assert.equal(await page.run(() => location.search), "")
    await press(page, 'button "Start trial of Pro"')
    await onStripe(page, "Stand-in payment page", "Pay")
    await says(page, "Welcome to Pro")
    await says(page, "First payment on")
    assert.equal(await page.run(() => location.search), "")
    // Another tab keeps the address clean of what Stripe added.
    await page.tabTo('tab "Plan"')
    await page.press("ArrowRight")
    await page.press("Enter")
    await says(page, "FAKE-")
    assert.equal(await page.run(() => location.search), "?tab=invoices")
  },
  async "switch to another plan"(page, { fresh }) {
    await page.go(settings(fresh))
    await press(page, 'button "Switch to Team"')
    await onStripe(page, "Stand-in customer portal", "Confirm")
    await says(page, "You switched to Team")
  },
  async "cancel, and change their mind"(page, { fresh }) {
    await page.go(settings(fresh))
    await press(page, 'button "Cancel subscription"')
    await confirm(page, "Keep Team", "Cancel subscription")
    await says(page, "Team ends on")
    assert.ok(await page.focused(), "Focus went nowhere after canceling")
    await press(page, 'button "Keep Team"')
    await silent(page, "Team ends on")
    assert.ok(await page.focused(), "Focus went nowhere after keeping")
  },
  async "pay a late invoice"(page, { late, stripe, settled }) {
    await page.go(settings(late))
    await says(page, "Your last payment failed")
    await page.tabTo('button "Pay $49"')
    await page.resize(320)
    stripe.faults.failures = 5
    await page.press("Enter")
    await says(page, "Try again soon.")
    await fits(page, "A payment that Stripe doesn't answer")
    stripe.faults.failures = 0
    await page.resize(1280)
    await page.lands('button "Pay $49"')
    await page.press("Enter")
    await onStripe(page, "Stand-in invoice", "Pay")
    await says(page, "This invoice is paid")
    // The billing page is read once on the way back, so the app must have
    // heard about the payment by then.
    await settled()
    // Stripe's page has no way back, so people use the browser's.
    await page.run(() => history.go(-2))
    await silent(page, "Your last payment failed")
    await says(page, "Renews on")
  },
  async "open an invoice"(page, { active }) {
    await page.go(settings(active))
    await page.tabTo('tab "Plan"')
    await page.press("ArrowRight")
    await page.lands('tab "Invoices"')
    await page.press("Enter")
    await press(page, 'button "View invoice FAKE-')
    await says(page, "Stand-in invoice")
    await page.run(() => history.back())
    // The open tab is in the address, so it's still open.
    await page.tabTo('button "View invoice FAKE-')
    await press(page, 'button "Show more"')
    await page.until("more invoices", () =>
      page.run(() => document.querySelectorAll("tbody tr").length > 12)
    )
  },
  async "keep their place when Stripe is down"(page, { active, stripe }) {
    await page.go(settings(active))
    await page.tabTo('button "Change payment method"')
    stripe.faults.failures = 5
    await page.press("Enter")
    await says(page, "Try again soon.")
    await page.lands('button "Change payment method"')
    // The page says so once, next to the button that failed.
    assert.deepEqual(
      await page.run(() =>
        [...document.querySelectorAll("[role=alert]")]
          .filter(({ textContent }) => textContent)
          .map((alert) => alert.closest("section")?.innerText.split("\n")[0])
      ),
      ["Payment details"]
    )
    stripe.faults.failures = 0
    await page.press("Enter")
    await onStripe(page, "Stand-in customer portal", "Done")
    await says(page, "Renews on")
  },
}

const operatorTasks = {
  async "find who owes something"(page, { late }) {
    await page.go("/admin/billing")
    await press(page, 'a "See who: 1 customer lost their plan')
    await page.lands('h1 "Customers"')
    await says(page, "Lantern Press")
    await silent(page, "Harbor Coffee")
    await page.tabTo('input "Whole email')
    await page.type(late)
    await page.press("Enter")
    // The status is still chosen, and this one isn't unpaid.
    await says(page, "No customer matches")
    await page.lands('input "Whole email')
    await press(page, 'button "Show everyone"')
    await says(page, "Harbor Coffee")
    assert.equal(await page.run(() => location.search), "")
    assert.ok(await page.focused(), "Focus went nowhere after the reset")
  },
  async "find who pays a price of no plan"(page) {
    await page.go("/admin/billing")
    await press(page, 'a "See who: 1 subscription gives no plan')
    await page.lands('h1 "Customers"')
    await says(page, "Pinecone Games")
    await silent(page, "Harbor Coffee")
    assert.equal(await page.run(() => location.search), "?status=other_price")
  },
  async "see what a customer owes"(page, { late }) {
    await page.go(`/admin/billing/customers/${late}`)
    await says(page, "$49 is late")
    await says(page, "Stripe tries again on")
  },
  async "end a subscription"(page, { trial }) {
    await page.go(`/admin/billing/customers/${trial}`)
    await press(page, 'button "Cancel at period end"')
    await confirm(page, "Keep subscription", "Cancel at period end")
    await says(page, "Canceled, and runs until")
    await press(page, 'button "Keep subscription"')
    await silent(page, "Canceled, and runs until")
    await press(page, 'button "Cancel now"')
    await confirm(page, "Keep subscription", "Cancel now")
    await says(page, "Their subscription has ended")
    assert.ok(await page.focused(), "Focus went nowhere after canceling")
  },
  async "have the app handle an event again"(page, { stripe }) {
    stripe.faults.failures = 1000
    const [subscription] = stripe.store.subscriptions.values()
    stripe.store.emit("customer.subscription.updated", subscription)
    await page.until("the event to fail", async () => {
      await page.go("/admin/billing/connection?status=failed")
      await loaded(page)
      await delay(500)
      return page.run(() => document.body.innerText.includes("Try again"))
    })
    stripe.faults.failures = 0
    await press(page, 'button "Try again: customer.subscription.updated"')
    await says(page, "No event has this status.")
    assert.ok(await page.focused(), "Focus went nowhere after the retry")
  },
  async "read the latest from Stripe"(page, { active, stripe }) {
    await page.go(`/admin/billing/customers/${active}`)
    await page.tabTo('button "Refresh"')
    stripe.faults.failures = 5
    await page.press("Enter")
    await says(page, "Try again soon.")
    stripe.faults.failures = 0
    await page.press("Enter")
    await silent(page, "Try again soon.")
    await page.lands('button "Refresh"')
    await page.go("/admin/billing/plans")
    await press(page, 'button "Refresh prices"')
    await page.lands('button "Refresh prices"')
  },
}

const memberTasks = {
  async "see the plan without managing it"(page, { active }) {
    await page.go(settings(active))
    await says(page, "can change the plan.")
    assert.equal(
      await page.run(() => document.querySelectorAll("[role=tab]").length),
      0
    )
  },
}

/** Every control has a name and shows on screen when it has focus. */
async function checkControls(page, path) {
  for (const width of [1280, 390, 320]) {
    await page.resize(width)
    await page.go(path)
    await loaded(page)
    await fits(page, `${path} at ${width}px`)
    for (let steps = 0; steps < 80; steps++) {
      await page.press("Tab")
      const focus = await page.focused()
      if (!focus) break
      assert.ok(focus.name, `${path}: a ${focus.role} has no name`)
      assert.ok(focus.inView, `${path}: ${focus.name} is out of view`)
    }
  }
  await page.resize(1280)
}

/**
 * Runs one person's tasks, then walks through their pages. Everyone gets an
 * app of their own, so they can all work at the same time.
 */
async function usedBy(person, tasks, pagesOf) {
  const app = await startBillingApp()
  let page
  try {
    const customers = await app.addCustomers()
    page = await openChrome({ base: app.base })
    await signIn(page, person)
    await page.until("the session", () =>
      page.run(() => !document.querySelector("input"))
    )
    for (const [name, task] of Object.entries(tasks)) {
      try {
        const { stripe, settled } = app
        await task(page, { ...customers, stripe, settled })
      } catch (error) {
        throw new Error(`${person.email} couldn't ${name}`, { cause: error })
      }
    }
    for (const path of pagesOf(customers)) await checkControls(page, path)
    assert.deepEqual(page.errors, [])
  } finally {
    await page?.close()
    await app.close()
  }
}

const results = await Promise.allSettled([
  usedBy(people.owner, customerTasks, ({ fresh, active, unpaid, ending }) => [
    settings(fresh),
    settings(unpaid),
    settings(ending),
    `${settings(active)}?tab=invoices`,
  ]),
  usedBy(people.admin, operatorTasks, ({ unknown }) => [
    "/admin/billing",
    "/admin/billing/customers",
    `/admin/billing/customers/${unknown}`,
    "/admin/billing/invoices",
    "/admin/billing/plans",
    "/admin/billing/connection",
  ]),
  usedBy(people.member, memberTasks, ({ active }) => [settings(active)]),
])
const failures = results.flatMap(({ reason }) => reason ?? [])
if (failures.length)
  throw new AggregateError(failures, "Billing doesn't work by keyboard")
const names = [customerTasks, operatorTasks, memberTasks].flatMap(Object.keys)
console.log(`Billing works by keyboard: ${names.join(", ")}.`)

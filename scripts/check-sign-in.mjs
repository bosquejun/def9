// Signs in to the sample's admin with Google and GitHub, using only a keyboard.
// A stand-in serves their pages, so no app has to be registered there.
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"

import { signIn } from "./app-server.mjs"
import { openChrome } from "./chrome.mjs"
import { checkControls, confirm, press, says } from "./page-checks.mjs"
import { people, startSignInApp } from "./sign-in-app.mjs"

const settings = "/settings/auth/sign-in-methods"

/** Picks an account on the stand-in's page. */
async function pick(page, provider, account) {
  await says(page, `Stand-in for ${provider}`)
  await press(page, `button "${account}`)
}

async function continueWith(page, provider, account) {
  await press(page, `button "Continue with ${provider}"`)
  await pick(page, provider, account)
}

async function signOut(page, name) {
  await press(page, `button "Account: ${name}"`)
  await page.lands('menuitem "Sign out"')
  await page.press("Enter")
  await page.lands('input "Email"')
}

/** Nothing of the provider's answer may stay in the address. */
const isAt = (page, address) =>
  page.until(`the address to be ${address}`, () =>
    page.run(
      (address) => location.pathname + location.search === address,
      address
    )
  )

/** The admin's security policy could take a message's styles away. */
const showsMessage = (page, text) =>
  page.until(`a message in the corner that says "${text}"`, () =>
    page.run((text) => {
      const [toast] = document.querySelectorAll("[data-sonner-toast]")
      if (!toast?.innerText.includes(text)) return false
      const { width, height, right, bottom } = toast.getBoundingClientRect()
      return (
        width > 200 &&
        height < 120 &&
        right <= innerWidth &&
        bottom <= innerHeight
      )
    }, text)
  )

const visitorTasks = {
  async "turn back at Google"(page) {
    await page.go("/admin")
    await continueWith(page, "Google", "Cancel")
    await says(page, "You canceled")
    await press(page, 'button "Go back"')
    await page.lands('input "Email"')
    await isAt(page, "/admin")
  },
  async "hear that their email has an account"(page) {
    await continueWith(page, "GitHub", "Sam Rivera")
    await says(page, `the email ${people.admin.email} already exists`)
    await press(page, 'button "Go back"')
    await page.lands('input "Email"')
  },
  async "create an account with Google"(page) {
    await continueWith(page, "Google", "Maya Chen")
    await says(page, "Create your organization")
    await page.tabTo('input "Name"')
    await page.type("Harbor Coffee")
    await page.press("Enter")
    await isAt(page, "/admin/o/harbor-coffee/")
  },
  async "set a password, then disconnect Google"(page, { password }) {
    await page.go(`/admin/o/harbor-coffee${settings}`, "section")
    await says(page, "Your only way to sign in")
    await page.tabTo('input "New password"')
    await page.type(password)
    await page.press("Enter")
    await showsMessage(page, "Password set")
    assert.ok(await page.focused(), "Focus went nowhere with the form")
    await press(page, 'button "Disconnect Google')
    await confirm(page, "Cancel", "Disconnect")
    // Its row stays, but the button is gone, so focus is in the next one.
    await page.lands('button "Connect GitHub"')
    await says(page, "Not connected")
  },
  async "sign in with the password instead"(page, { password }) {
    // Without the message, which hands focus back while it shows.
    await page.go("/admin/o/harbor-coffee/")
    await signOut(page, "Maya Chen")
    await signIn(page, { ...people.maya, password })
    await isAt(page, "/admin/o/harbor-coffee/")
  },
}

const adminTasks = {
  async "connect Google, and sign in with it"(page) {
    await signIn(page, people.admin)
    await page.until("the admin", () =>
      page.run(() => Boolean(document.getElementById("content")))
    )
    await page.go(`/admin${settings}`, "section")
    await press(page, 'button "Connect Google"')
    await pick(page, "Google", "Sam Rivera")
    await says(page, `${people.admin.email} · Connected`)
    await isAt(page, `/admin${settings}`)
    await signOut(page, "admin@example.test")
    await continueWith(page, "Google", "Sam Rivera")
    await says(page, `${people.admin.email} · Connected`)
  },
  async "sign in again before connecting GitHub"(page, { app }) {
    app.ageSessions()
    await press(page, 'button "Connect GitHub"')
    await says(page, "Sign in again first")
    await press(page, 'button "Sign in again"')
    await page.lands('input "Email"')
    await continueWith(page, "Google", "Sam Rivera")
    await page.until("the page they left", () =>
      page.run(() => Boolean(document.querySelector("section li")))
    )
    await press(page, 'button "Connect GitHub"')
    await pick(page, "GitHub", "Sam Rivera")
    await page.until("both accounts", () =>
      page.run(
        () =>
          document.querySelectorAll("section li button").length === 2 &&
          !/Not connected/.test(document.body.innerText)
      )
    )
  },
}

/** Sign-up is off in their app, so only their invite lets them in. */
const invitedTasks = {
  async "see no way to sign up without an invite"(page) {
    await page.go("/admin")
    await page.lands('input "Email"')
    assert.ok(
      await page.run(
        () => !document.body.innerText.includes("Create an account")
      )
    )
  },
  async "create an account with an invite and Google, then join"(
    page,
    { app }
  ) {
    await page.go(await app.inviteOwner("Harbor Coffee"))
    await press(page, 'button "Create an account"')
    await continueWith(page, "Google", "Maya Chen")
    await press(page, 'button "Join"')
    await isAt(page, "/admin/o/harbor-coffee/")
  },
  async "create an account with an invite and a password"(
    page,
    { app, password }
  ) {
    await signOut(page, "Maya Chen")
    await page.go(await app.inviteOwner("Canal Books"))
    await press(page, 'button "Create an account"')
    await page.lands('input "Name"')
    await page.type("Noor Haddad")
    await page.tabTo('input "Email"')
    await page.type("noor@example.test")
    await page.tabTo('input "Password"')
    await page.type(password)
    await page.press("Enter")
    await press(page, 'button "Join"')
    await isAt(page, "/admin/o/canal-books/")
  },
}

/** Runs one person's tasks in an app of their own, so all can work at once. */
async function usedBy(person, tasks, pages, options) {
  const app = await startSignInApp(options)
  let page
  try {
    page = await openChrome({ base: app.base })
    const password = randomUUID()
    for (const [name, task] of Object.entries(tasks)) {
      try {
        await task(page, { app, password })
      } catch (error) {
        throw new Error(`${person} couldn't ${name}`, { cause: error })
      }
    }
    for (const path of pages) await checkControls(page, path)
    await page.run(() => fetch("/api/v1/auth/sign-out", { method: "POST" }))
    await checkControls(page, "/admin")
    assert.deepEqual(page.errors, [])
  } finally {
    await page?.close()
    await app.close()
  }
}

const results = await Promise.allSettled([
  usedBy("A visitor", visitorTasks, [`/admin/o/harbor-coffee${settings}`]),
  usedBy("The admin", adminTasks, [`/admin${settings}`]),
  usedBy(
    "An invited owner",
    invitedTasks,
    [`/admin/o/canal-books${settings}`],
    { signUp: false }
  ),
])
const failures = results.flatMap(({ reason }) => reason ?? [])
if (failures.length)
  throw new AggregateError(
    failures,
    "Provider sign-in doesn't work by keyboard"
  )
const names = [visitorTasks, adminTasks, invitedTasks].flatMap(Object.keys)
console.log(`Provider sign-in works by keyboard: ${names.join(", ")}.`)

// Uses the admin of the site's task list in Chrome: its generated and custom
// screens, its brand, then a layout of its own in an app with organizations.
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { apiClient, signIn, startServer } from "./app-server.mjs"
import { brand } from "./check-tasks.mjs"
import { openChrome } from "./chrome.mjs"

const teal = "rgb(15, 118, 110)"
const says = (page, text) =>
  page.until(`"${text}"`, () =>
    page.run((text) => document.body.innerText.includes(text), text)
  )

/** The brand in the tab, the picture and the main button of a page. */
const brandOn = (page, button) =>
  page.run((button) => {
    const logo = document.querySelector("img[alt=Studio]")
    const main = [...document.querySelectorAll("button")].find(
      ({ textContent }) => textContent === button
    )
    return {
      icon: document.querySelector("link[rel=icon]").getAttribute("href"),
      logo: logo?.getAttribute("src"),
      drawn: Boolean(logo?.naturalWidth && logo.clientHeight),
      color: main && getComputedStyle(main).backgroundColor,
    }
  }, button)

/** Follows "Check the result" on the task editor page, and the list's form. */
async function editTasks(page) {
  const expected = {
    icon: brand.branding.favicon,
    logo: brand.branding.logo,
    drawn: true,
    color: teal,
  }
  await page.go("/admin/tasks")
  assert.deepEqual(await brandOn(page, "New task"), expected)
  await page.tabTo('button "New task"')
  await page.press("Enter")
  await page.tabTo('input "Title"')
  await page.press("Enter")
  await says(page, "Enter a title")
  await page.type("Buy soil")
  await page.press("Enter")
  await page.tabTo('button "View Buy soil"')

  // The tutorial's page replaces the generated one.
  await page.press("Enter")
  await page.until("the task editor", () =>
    page.run(() => document.querySelector("h1")?.textContent === "Edit task")
  )
  const title = () => page.run(() => document.querySelector("main input").value)
  await page.tabTo('input "Title"')
  await page.retype("")
  await says(page, "1 unsaved change")
  await page.tabTo('button "Save"')
  await page.press("Enter")
  await says(page, "Enter a title")
  assert.equal(await title(), "")
  await page.tabTo('button "Discard"')
  await page.press("Enter")
  await page.until(
    "the saved title",
    async () => (await title()) === "Buy soil"
  )
  await page.tabTo('input "Title"')
  await page.retype("Buy compost")
  await page.tabTo('button "Save"')
  await page.press("Enter")
  await page.until("the change to be saved", () =>
    page.run(() => !document.body.innerText.includes("unsaved"))
  )

  // Links keep the page open, so these show what the cache has.
  await page.tabTo('a "Tasks"')
  await page.press("Enter")
  await page.tabTo('button "View Buy compost"')
  await page.tabTo('a "Home"')
  await page.press("Enter")
  await says(page, "Open tasks")
  await says(page, "Buy compost")
}

const shell = `import { ModuleLink, useModule, usePermission, useTenant } from "@def9/admin-kit"
import { contract as organizations } from "@def9/organizations/contract"
import { Button } from "@def9/ui/components/button"
import { useQuery } from "@tanstack/react-query"
import type { ReactNode } from "react"

import { contract, permissions } from "../contract.ts"

export function Shell({ children }: { children: ReactNode }) {
  const moderates = usePermission(contract, permissions.tasks.moderate)
  const { id, open } = useTenant()
  const { q } = useModule(organizations)
  const { data: mine } = useQuery(q.listOrganizations.queryOptions({}))
  return (
    <div className="grid gap-space-large p-space-large">
      <a href="#studio">Skip to the page</a>
      <nav aria-label="Studio" className="flex gap-space-large">
        <ModuleLink to="/">All tasks</ModuleLink>
        <ModuleLink to="/done">Finished</ModuleLink>
        {moderates && <span>You moderate tasks</span>}
        {id && <Button onClick={() => open(null)}>Close {id}</Button>}
        {!id &&
          mine?.map((item) => (
            <Button key={item.id} onClick={() => open(item.id)}>
              Open {item.name}
            </Button>
          ))}
      </nav>
      <main id="studio" tabIndex={-1}>{children}</main>
    </div>
  )
}
`

/** Gives the app the layout above, and organizations for it to switch. */
function writeShell(root) {
  const edit = (file, ...changes) => {
    let source = readFileSync(join(root, file), "utf8")
    for (const [from, to] of changes) {
      assert.ok(source.includes(from), `${file} has no ${from}`)
      source = source.replace(from, to)
    }
    writeFileSync(join(root, file), source)
  }
  writeFileSync(join(root, "src/modules/tasks/admin/shell.tsx"), shell)
  edit(
    "src/modules/tasks/admin/index.ts",
    [
      "import { OpenTasks }",
      'import { Shell } from "./shell.tsx"\nimport { OpenTasks }',
    ],
    ["defineAdmin(contract, {", "defineAdmin(contract, {\n  shell: Shell,"]
  )
  edit(
    "src/def9.config.ts",
    [
      "import admin",
      'import organizations from "@def9/organizations"\nimport admin',
    ],
    [
      "tasks(), admin({",
      'organizations(), tasks(), admin({"shellModule":"tasks",',
    ]
  )
}

async function useShell(page, organization) {
  await page.go("/admin/tasks")
  assert.equal(
    await page.run(() =>
      Boolean(document.querySelector("[data-slot=sidebar]"))
    ),
    false
  )
  await says(page, "You moderate tasks")
  await page.tabTo('a "Skip to the page"')
  await page.press("Enter")
  await page.lands('main "')
  await page.go("/admin/tasks")
  await page.tabTo('a "Finished"')
  await page.press("Enter")
  await says(page, "Nothing done yet.")

  await page.go(`/admin/o/${organization}/tasks`)
  await page.tabTo(`button "Close ${organization}"`)
  await page.press("Enter")
  await page.until("the organization to close", () =>
    page.run(() => location.pathname === "/admin/")
  )
  await page.tabTo('button "Open Acme"')
  await page.press("Enter")
  await page.until("the organization to open", () =>
    page.run((id) => location.pathname === `/admin/o/${id}/`, organization)
  )
  await page.tabTo(`button "Close ${organization}"`)
}

/** `command` runs the CLI in `root`, where the tasks app is already built. */
export async function useTasksAdmin(root, command) {
  const token = randomUUID()
  const account = (name) => ({
    email: `${name}@example.test`,
    password: randomUUID(),
  })
  const [owner, helper] = [account("owner"), account("helper")]
  const start = () =>
    startServer({
      cwd: root,
      token,
      env: { DEF9_SQLITE_PATH: join(root, "tasks.sqlite") },
    })
  /** Signs in with a browser of its own and runs the steps there. */
  async function visit({ base }, person, steps) {
    const page = await openChrome({ base })
    try {
      await page.go("/admin", "input")
      const { icon, logo, drawn, color } = await brandOn(page, "Sign in")
      assert.deepEqual(
        [icon, logo, drawn, color],
        [brand.branding.favicon, brand.branding.logo, true, teal]
      )
      await signIn(page, person)
      await steps(page)
      assert.deepEqual(page.errors, [])
    } finally {
      await page.close()
    }
  }

  let server = await start()
  let call
  let member
  try {
    call = apiClient(server.base)
    await call("auth/setup", { token, ...owner })
    member = (await apiClient(server.base)("auth/sign-up", helper)).user
    await Promise.all([
      visit(server, owner, async (page) => {
        await says(page, "Open tasks")
        await editTasks(page)
      }),
      visit(server, helper, (page) => says(page, "You don’t have access")),
    ])
  } finally {
    await server.close()
  }

  writeShell(root)
  command("build")
  server = await start()
  try {
    call = apiClient(server.base)
    await call("auth/sign-in", owner)
    const { id } = await call("organizations", { name: "Acme" })
    // Opens the admin and nothing else.
    const role = await call("auth/roles", { name: "Helper" })
    const { name } = (await call("auth/roles/permissions")).find(
      ({ label }) => label === "Open the admin"
    )
    const grant = { permissions: [name] }
    await call(`auth/roles/permissions/${role.id}`, grant, "PUT")
    const holder = { userId: member.id, roleId: role.id }
    await call("auth/roles/assignments", holder)
    await Promise.all([
      visit(server, owner, async (page) => {
        await says(page, "All tasks")
        await useShell(page, id)
      }),
      visit(server, helper, async (page) => {
        await says(page, "All tasks")
        const shown = await page.run(() => document.body.innerText)
        assert.ok(!shown.includes("You moderate tasks"))
      }),
    ])
  } finally {
    await server.close()
  }
}

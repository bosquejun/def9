import assert from "node:assert/strict"
import { test } from "node:test"

import {
  before,
  Def9Error,
  defineContract,
  defineModule,
  isError,
  query,
} from "@def9/core"
import {
  createApp,
  createModuleRunner,
  defineHandlers,
  defineService,
} from "@def9/core/server"
import { z } from "zod"

import {
  ada,
  club,
  clubConfig,
  clubHandlers,
  desk,
  limits,
  startClub,
  type SizeStep,
} from "./support/club.ts"

const none = defineContract({ operations: {} })

test("an extension refuses another module's operation with a reason", async () => {
  const { app, members, join } = await startClub(async ({ api, refuse }) => {
    const { data } = await api(club).members({})
    if (data.length >= 1) throw refuse("The club is full.")
  })
  assert.deepEqual((await join({ name: "Ada" })).data, { name: "Ada" })
  await assert.rejects(join({ name: "Bea" }), (failure: unknown) => {
    assert.ok(isError(failure, app.api(club).as(ada).join, "EXTENSION_REFUSED"))
    assert.equal(failure.kind, "forbidden")
    assert.equal(failure.message, "The club is full.")
    // Tells a client which extension it was, such as to offer an upgrade.
    const { extension }: { extension: string } = failure.details
    assert.equal(extension, "limits.size")
    return true
  })
  assert.deepEqual(
    await app.modules[0].invoke("join", { name: "Bea" }, { authUser: ada }),
    {
      kind: "extension_refused",
      extension: "limits.size",
      reason: "The club is full.",
    }
  )
  assert.deepEqual(members, ["Ada"])
})

test("a refusal stands even when the step doesn't throw it, or catches it", async () => {
  for (const step of [
    ({ refuse }: { refuse: (reason: string) => never }) => {
      refuse("Closed.")
    },
    async ({ refuse }: { refuse: (reason: string) => never }) => {
      try {
        refuse("Closed.")
      } catch {
        // As code does that lets everyone in while another module is down.
      }
    },
  ]) {
    const { members, join } = await startClub(step)
    await assert.rejects(join({ name: "Ada" }), { message: "Closed." })
    assert.deepEqual(members, [])
  }
})

test("a step runs after the access and input checks, with a copy of the checked input", async () => {
  const seen: unknown[] = []
  const { app, members } = await startClub(({ input, authUser, actor }) => {
    seen.push([input.name, authUser.id, actor.kind])
    input.name = "Mallory"
  })
  const [runner] = app.modules
  const invoke = (input: unknown, id?: string) =>
    runner.invoke("join", input, id ? { authUser: { id } } : undefined)

  assert.equal((await invoke({ name: "Ada" })).kind, "unauthenticated")
  assert.equal((await invoke({ name: "Ada" }, "eve")).kind, "forbidden")
  assert.equal((await invoke({ name: "  " }, "ada")).kind, "invalid_input")
  assert.deepEqual(seen, [])

  assert.deepEqual(await invoke({ name: " Ada " }, "ada"), {
    kind: "success",
    data: { name: "Ada" },
  })
  assert.deepEqual(seen, [["Ada", "ada", "user"]])
  assert.deepEqual(members, ["Ada"])
})

test("an operation doesn't run when a step before it fails", async () => {
  const { app, members, logs, join } = await startClub(() => {
    throw new Error("Billing is down")
  })
  await assert.rejects(join({ name: "Ada" }), (failure: unknown) => {
    assert.ok(failure instanceof Def9Error)
    assert.equal(failure.code, "EXTENSION_FAILED")
    assert.deepEqual(failure.details, { extension: "limits.size" })
    assert.doesNotMatch(failure.message, /Billing/)
    return true
  })
  assert.deepEqual(members, [])
  const entry = logs.find(({ level }) => level === "error")
  assert.match(String(entry?.fields.err), /Billing is down/)
  assert.equal(entry?.fields.operation, "join")

  await app.close()
})

test("a refusal without a reason fails, even when the step catches it", async () => {
  for (const step of [
    ({ refuse }) => refuse(" "),
    ({ refuse }) => {
      try {
        refuse(" ")
      } catch {
        // The step must not open the operation by swallowing its own mistake.
      }
    },
  ] satisfies SizeStep[]) {
    const { members, logs, join } = await startClub(step)
    await assert.rejects(join({ name: "Ada" }), { code: "EXTENSION_FAILED" })
    assert.deepEqual(members, [])
    const entry = logs.find(({ level }) => level === "error")
    assert.match(String(entry?.fields.err), /tells the caller why/)
  }
})

test("a step also runs for calls between modules, as the same caller", async () => {
  const callers: string[] = []
  const { app, join } = await startClub(({ authUser, actor, refuse }) => {
    callers.push(actor.kind === "system" ? actor.reason : authUser.id)
    if (authUser.id === "bea") refuse("Not today.")
  })
  await app.api(desk).as(ada).signUp()
  await join({ name: "Ada" })
  await app.api(club).asSystem("import").join({ name: "Cleo" })
  assert.deepEqual(callers, ["ada", "ada", "import"])

  // The module that made the call decides what a refusal means for its own caller.
  await assert.rejects(app.api(desk).as({ id: "bea" }).signUp(), {
    code: "EXTENSION_REFUSED",
    operation: "club.join",
  })
})

test("a step doesn't run again for calls it makes itself", async () => {
  let runs = 0
  const { members, join } = await startClub(async ({ api, input }) => {
    runs++
    await api(club).join({ name: `${input.name}'s guest` })
    // Another module's operation leads back to the club, still from this step.
    await api(desk).signUp()
  })
  await join({ name: "Ada" })
  assert.equal(runs, 1)
  assert.deepEqual(members, ["Ada's guest", "ada", "Ada"])
  await join({ name: "Bea" })
  assert.equal(runs, 2)
})

test("several extensions run in the config's order until one refuses", async () => {
  const ran: string[] = []
  const extension = (id: string) =>
    defineModule({ id, contract: none, adds: { gate: before(club, "join") } })
  const [first, second, third] = [
    extension("first"),
    extension("second"),
    extension("third"),
  ]
  const members: string[] = []
  const app = createApp(
    clubConfig([first(), second(), third()]),
    ...clubHandlers(members),
    ...[first, second, third].map((module) =>
      defineHandlers(
        module,
        {},
        {
          adds: {
            gate({ refuse }) {
              ran.push(module.id)
              if (module === second) refuse("Second says no.")
            },
          },
        }
      )
    )
  )
  await app.start()
  await assert.rejects(app.api(club).as(ada).join({ name: "Ada" }), {
    message: "Second says no.",
    details: { extension: "second.gate" },
  })
  assert.deepEqual(ran, ["first", "second"])
  assert.deepEqual(members, [])
})

test("a step uses its own module's services, and logs under its own name", async () => {
  const counter = defineService(limits, {
    lifetime: "module",
    setup: () => {
      let count = 0
      return { next: () => ++count }
    },
  })
  const other = defineModule({ id: "other", contract: none })
  const foreign = defineService(other, { setup: () => ({}) })
  const { logs, join } = await startClub(({ use, logger, input }) => {
    logger.info(`Visitor ${use(counter).next()}`)
    // @ts-expect-error A step only gets the services of its own module.
    if (input.name === "Eve") use(foreign)
  })
  await join({ name: "Ada" })
  await join({ name: "Bea" })
  const visits = logs.filter(({ message }) => message.startsWith("Visitor"))
  assert.deepEqual(
    visits.map(({ message }) => message),
    ["Visitor 1", "Visitor 2"]
  )
  assert.equal(visits[0].fields.moduleId, "limits")
  assert.equal(visits[0].fields.addition, "size")
  assert.equal(visits[0].fields.before, "club.join")
  await assert.rejects(join({ name: "Eve" }), { code: "EXTENSION_FAILED" })
})

test("an addition the app turned off never runs", async () => {
  const members: string[] = []
  const app = createApp(
    clubConfig([{ ...limits(), adds: { size: false } }]),
    ...clubHandlers(members),
    defineHandlers(
      limits,
      {},
      { adds: { size: ({ refuse }) => refuse("No.") } }
    )
  )
  await app.start()
  await app.api(club).as(ada).join({ name: "Ada" })
  assert.deepEqual(members, ["Ada"])
  assert.equal(app.modules[0].operationExtended("join"), false)
})

test("adapters can tell which operations an extension may refuse", async () => {
  const { app } = await startClub(() => {})
  const [runner] = app.modules
  assert.equal(runner.operationExtended("join"), true)
  assert.equal(runner.operationExtended("members"), false)
  // A runner on its own has no other modules around it.
  const ping = query({
    auth: "public",
    input: z.object({}),
    output: z.object({}),
  })
  const alone = defineModule({
    id: "alone",
    contract: defineContract({ operations: { ping } }),
  })
  assert.equal(
    createModuleRunner(
      alone,
      defineHandlers(alone, { ping: () => ({}) })
    ).operationExtended("ping"),
    false
  )
})

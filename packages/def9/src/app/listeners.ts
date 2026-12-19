import { z } from "zod"

import type { Logger } from "./logger.ts"
import { eventName, isEvent, type EventDefinition } from "../contract/events.ts"
import type { Module } from "../contract/module.ts"
import type { UseApi } from "../server/api.ts"

/** What a listener receives besides the payload. */
export type ListenerContext = {
  /** The event this run delivers. */
  event: { id: string; name: string; emittedAt: Date }
  /** Which try this is, starting at 1. */
  attempt: number
  /** Aborts when the try runs out of time or the app stops. */
  signal: AbortSignal
  /** Calls installed modules as the system, with the listener's name as the reason. */
  api: UseApi
  logger: Logger
}

const listenerOptionsSchema = z
  .strictObject({
    name: z
      .string()
      .regex(/^[a-z][A-Za-z0-9]*$/, "Name listeners in camelCase")
      .describe(
        "Names the listener in queued deliveries and logs. Keep it stable: a delivery queued under a name the app no longer has never runs."
      ),
    attempts: z
      .int()
      .min(1)
      .max(100)
      .default(5)
      .describe(
        "How many times to try one delivery before it is marked failed."
      ),
    backoffMs: z
      .int()
      .min(0)
      .max(3_600_000)
      .default(1_000)
      .describe(
        "Wait before the first retry. Each later retry waits twice as long."
      ),
    timeoutMs: z
      .int()
      .min(1)
      .max(3_600_000)
      .default(60_000)
      .describe("How long one try may run before it counts as failed."),
    run: z
      .custom<(...args: never[]) => Promise<void>>(
        (value) => typeof value === "function",
        "Expected an async function that reacts to the event"
      )
      .describe("Reacts to one event. Throw to have it retried."),
  })
  .describe("The app's reaction to a module's event.")

/** The app's reaction to one module's event, from `on()`. */
export type Listener<Event extends EventDefinition = EventDefinition> =
  Readonly<
    Omit<z.output<typeof listenerOptionsSchema>, "run"> & {
      kind: "listener"
      event: Event
      run: (
        payload: ListenerPayload<Event>,
        context: ListenerContext
      ) => Promise<void>
    }
  >

/** A listener for any event takes no payload type, so every listener fits it. */
type ListenerPayload<Event extends EventDefinition> =
  EventDefinition extends Event ? never : z.output<Event["payload"]>

export const listenerSchema = z
  .custom<Listener>(
    (value) =>
      typeof value === "object" &&
      value !== null &&
      Reflect.get(value, "kind") === "listener",
    "Expected a listener from on()"
  )
  .describe("Reacts to a module's event in the background.")

/**
 * Reacts to a module's event. Each listener runs as a background job after
 * the change that emitted the event is stored, as the system, and is retried
 * when it throws. The emitting operation never waits for it or sees it fail.
 */
export function on<Event extends EventDefinition>(
  event: Event,
  listener: {
    name: string
    attempts?: number
    backoffMs?: number
    timeoutMs?: number
    run: (
      payload: z.output<NoInfer<Event>["payload"]>,
      context: ListenerContext
    ) => Promise<void>
  }
): Listener<Event> {
  if (!isEvent(event)) {
    throw new Error(
      "on() takes an event from a module's contract, such as auth.contract.events.userSignedUp"
    )
  }
  return Object.freeze({
    ...listenerOptionsSchema.parse(listener),
    kind: "listener",
    event,
  }) as Listener<Event>
}

/** The installed module that declares an event, and its name there. */
export function findEventOwner(
  modules: readonly Module[],
  event: EventDefinition
) {
  for (const module of modules) {
    const name = eventName(module.contract.events, event)
    if (name) return { module, name: `${module.id}.${name}` }
  }
  return undefined
}

/** Problems with the app's listeners: unknown events and repeated names. */
export function listenerIssues(
  modules: readonly Module[],
  listeners: readonly Listener[]
) {
  const issues: { index: number; message: string }[] = []
  const names = new Set<string>()
  for (const [index, { event, name }] of listeners.entries()) {
    if (!findEventOwner(modules, event)) {
      issues.push({
        index,
        message: `Listener ${name} reacts to an event of a module that isn't installed. Add the module to modules, or remove the listener.`,
      })
    }
    if (names.has(name)) {
      issues.push({
        index,
        message: `Two listeners are named ${name}. Give each its own name.`,
      })
    }
    names.add(name)
  }
  return issues
}

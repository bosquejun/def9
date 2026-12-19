import { z } from "zod"

import type { Listener } from "../app/listeners.ts"
import type { Logger } from "../app/logger.ts"
import { eventName, type EventDefinition } from "../contract/events.ts"
import type { Module } from "../contract/module.ts"
import { createId } from "../data/id.ts"
import { afterCommit } from "../data/transaction.ts"
import type { JobDefinition } from "../jobs/definition.ts"
import type { JobQueue, RegisteredJob } from "../jobs/queue.ts"
import { findEventOwner } from "../app/listeners.ts"
import {
  actorLogFields,
  createModuleApi,
  systemContext,
  type UseApi,
} from "./api.ts"

/** The job name a listener's deliveries are queued under. */
const jobName = (listener: Listener) => `listener:${listener.name}`

function deliverySchema(event: EventDefinition) {
  return z.object({
    id: z.string(),
    event: z.string(),
    emittedAt: z.iso.datetime(),
    payload: event.payload,
  })
}

/** Turns each listener into a job that delivers one event to it, as the system. */
export function listenerJobs(
  listeners: readonly Listener[],
  modules: readonly Module[],
  getRunners: () => readonly object[],
  logger: Logger
): RegisteredJob[] {
  return listeners.map((listener) => {
    const owner = findEventOwner(modules, listener.event)
    if (!owner) {
      throw new Error(
        `Listener ${listener.name} reacts to an event of a module that isn't installed`
      )
    }
    const name = jobName(listener)
    const definition: JobDefinition = Object.freeze({
      kind: "job",
      module: owner.module,
      input: deliverySchema(listener.event),
      attempts: listener.attempts,
      backoffMs: listener.backoffMs,
      timeoutMs: listener.timeoutMs,
      run: async () => {},
    })
    return {
      name,
      definition,
      async run(input, { attempt, signal }) {
        const delivery = input as z.output<ReturnType<typeof deliverySchema>>
        const context = systemContext(name)
        const listenerLogger = logger.child({
          listener: listener.name,
          event: delivery.event,
          eventId: delivery.id,
          attempt,
          ...actorLogFields(context.actor),
        })
        const api: UseApi = (target) =>
          createModuleApi(target, getRunners(), context)
        // The delivery's payload was parsed by this listener's event schema.
        const run = listener.run as (
          payload: unknown,
          context: Parameters<Listener["run"]>[1]
        ) => Promise<void>
        await run(delivery.payload, {
          event: {
            id: delivery.id,
            name: delivery.event,
            emittedAt: new Date(delivery.emittedAt),
          },
          attempt,
          signal,
          api,
          logger: listenerLogger,
        })
      },
    }
  })
}

/** What emitting needs from the app: its listeners and the queue that delivers to them. */
export type EventBus = {
  listeners: readonly Listener[]
  queue: JobQueue
}

/**
 * Emits one of a module's events. It checks the payload, then queues one
 * delivery per listener once any transaction around the call commits.
 */
export async function emitEvent(
  module: Module,
  event: EventDefinition,
  payload: unknown,
  bus: EventBus | undefined
) {
  const name = eventName(module.contract.events, event)
  if (!name) {
    throw new Error(
      `Module ${module.id} can only emit events its own contract declares`
    )
  }
  const fullName = `${module.id}.${name}`
  await event.payload.parseAsync(payload)
  const json: unknown = JSON.parse(JSON.stringify(payload ?? null))
  if (!(await event.payload.safeParseAsync(json)).success) {
    throw new Error(
      `The payload of event ${fullName} doesn't survive JSON. Emit plain values, such as ISO strings instead of dates.`
    )
  }
  const id = createId("evt")
  const targets = bus?.listeners.filter((entry) => entry.event === event) ?? []
  if (!bus || !targets.length) return { id }
  const delivery = {
    id,
    event: fullName,
    emittedAt: new Date().toISOString(),
    payload: json,
  }
  await afterCommit(async () => {
    for (const listener of targets) {
      await bus.queue.store(jobName(listener), delivery)
    }
  })
  return { id }
}

import { z } from "zod"

const eventDefinitionSchema = z
  .strictObject({
    payload: z
      .instanceof(z.ZodType)
      .describe(
        "Zod schema for what the event carries. Values must survive JSON, since listeners may run later or elsewhere."
      ),
    description: z
      .string()
      .min(1)
      .optional()
      .describe("What happened, for people and agents."),
  })
  .describe(
    "Something that happened in a module, which listeners the app sets up may react to."
  )

/** Something a module announces, from `event()`. */
export type EventDefinition<Payload extends z.ZodType = z.ZodType> = Readonly<{
  kind: "event"
  payload: Payload
  description?: string
}>

export function isEvent(value: unknown): value is EventDefinition {
  return (
    typeof value === "object" &&
    value !== null &&
    Reflect.get(value, "kind") === "event" &&
    Reflect.get(value, "payload") instanceof z.ZodType
  )
}

/**
 * Declares an event in a contract: something that happened, such as a user
 * signing up. Services emit it, and listeners the app sets up with `on()`
 * react to it. Name events in the past tense.
 */
export function event<const Payload extends z.ZodType>(definition: {
  payload: Payload
  description?: string
}) {
  const parsed = eventDefinitionSchema.parse(definition)
  return Object.freeze({ kind: "event", ...parsed }) as EventDefinition<Payload>
}

export const eventsSchema = z
  .record(
    z.string().regex(/^[a-z][A-Za-z0-9]*$/, "Name events in camelCase"),
    z.custom<EventDefinition>(isEvent, "Expected an event()")
  )
  .describe("Events from event() that the module emits, keyed by name.")

/** The events a module's contract declares. */
export type ContractEvents<Definition> = Definition extends {
  contract: { events?: infer Events }
}
  ? NonNullable<Events>
  : {}

/** Finds the name of an event in a contract, by identity. */
export function eventName(
  events: Readonly<Record<string, EventDefinition>> | undefined,
  candidate: EventDefinition
) {
  for (const [name, entry] of Object.entries(events ?? {})) {
    if (entry === candidate) return name
  }
  return undefined
}

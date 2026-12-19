import { z } from "zod"

const fields = [
  { name: "minute", min: 0, max: 59 },
  { name: "hour", min: 0, max: 23 },
  { name: "day of month", min: 1, max: 31 },
  { name: "month", min: 1, max: 12 },
  { name: "day of week", min: 0, max: 7 },
] as const

/** The values each of a schedule's five fields allows. */
export type Schedule = Readonly<{
  minutes: ReadonlySet<number>
  hours: ReadonlySet<number>
  days: ReadonlySet<number>
  months: ReadonlySet<number>
  weekdays: ReadonlySet<number>
  /** Whether day of month or day of week was restricted, which decides how they combine. */
  anyDay: boolean
  anyWeekday: boolean
}>

function parseField(text: string, field: (typeof fields)[number]) {
  const values = new Set<number>()
  for (const part of text.split(",")) {
    const match = /^(\*|(\d+)(?:-(\d+))?)(?:\/(\d+))?$/.exec(part)
    if (!match) throw new Error(`Invalid ${field.name} "${part}"`)
    const [, range, from, to, step] = match
    const start = range === "*" ? field.min : Number(from)
    const end =
      range === "*"
        ? field.max
        : to === undefined
          ? step
            ? field.max
            : start
          : Number(to)
    const every = step === undefined ? 1 : Number(step)
    if (start < field.min || end > field.max || start > end || every < 1) {
      throw new Error(
        `Invalid ${field.name} "${part}": use values from ${field.min} to ${field.max}`
      )
    }
    for (let value = start; value <= end; value += every) values.add(value)
  }
  return values
}

/**
 * Reads a five-field cron expression: minute, hour, day of month, month and
 * day of week, in UTC. Fields take `*`, numbers, ranges `1-5`, lists `1,15`
 * and steps `*\/15`. Sunday is 0 or 7.
 */
export function parseSchedule(expression: string): Schedule {
  const parts = expression.trim().split(/\s+/)
  if (parts.length !== 5) {
    throw new Error(
      `Expected five fields in schedule "${expression}": minute hour day-of-month month day-of-week`
    )
  }
  const [minutes, hours, days, months, weekdays] = parts.map((part, index) =>
    parseField(part, fields[index])
  )
  if (weekdays.has(7)) weekdays.add(0)
  return Object.freeze({
    minutes,
    hours,
    days,
    months,
    weekdays,
    anyDay: parts[2] === "*",
    anyWeekday: parts[4] === "*",
  })
}

export const scheduleSchema = z
  .string()
  .superRefine((value, context) => {
    try {
      parseSchedule(value)
    } catch (error) {
      context.addIssue({ code: "custom", message: (error as Error).message })
    }
  })
  .describe(
    'Cron expression in UTC with five fields, such as "0 2 * * *" for 02:00 every day.'
  )

function matches(schedule: Schedule, time: Date) {
  if (!schedule.minutes.has(time.getUTCMinutes())) return false
  if (!schedule.hours.has(time.getUTCHours())) return false
  if (!schedule.months.has(time.getUTCMonth() + 1)) return false
  const day = schedule.days.has(time.getUTCDate())
  const weekday = schedule.weekdays.has(time.getUTCDay())
  // Like cron: when both are restricted, either one matching is enough.
  if (!schedule.anyDay && !schedule.anyWeekday) return day || weekday
  return day && weekday
}

const minuteMs = 60_000
/** How far back a late tick looks for a missed slot. */
const lookBackMinutes = 24 * 60

/**
 * The latest minute the schedule fires in after `after` and up to `until`, in
 * milliseconds, or undefined if it doesn't fire then. Slots more than a day
 * old are skipped.
 */
export function latestSlot(schedule: Schedule, after: number, until: number) {
  let slot = Math.floor(until / minuteMs) * minuteMs
  const earliest = Math.max(after, until - lookBackMinutes * minuteMs)
  for (; slot > earliest; slot -= minuteMs) {
    if (matches(schedule, new Date(slot))) return slot
  }
  return undefined
}

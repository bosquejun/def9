/** A short name for a browser and system, from a User-Agent header. */
export function describeDevice(userAgent: string | null) {
  if (!userAgent) return { name: "Unknown device", mobile: false }
  const browser =
    [
      ["Edg/", "Edge"],
      ["OPR/", "Opera"],
      ["Firefox/", "Firefox"],
      ["Chrome/", "Chrome"],
      ["Safari/", "Safari"],
    ].find(([token]) => userAgent.includes(token))?.[1] ?? "Unknown browser"
  const system = [
    ["iPhone", "iPhone"],
    ["iPad", "iPad"],
    ["Android", "Android"],
    ["Mac OS X", "macOS"],
    ["Macintosh", "macOS"],
    ["Windows", "Windows"],
    ["CrOS", "ChromeOS"],
    ["Linux", "Linux"],
  ].find(([token]) => userAgent.includes(token))?.[1]
  return {
    name: system ? `${browser} on ${system}` : browser,
    mobile: /iPhone|Android|Mobile/.test(userAgent),
  }
}

const units: [Intl.RelativeTimeFormatUnit, number][] = [
  ["day", 86_400_000],
  ["hour", 3_600_000],
  ["minute", 60_000],
]

/** "5 minutes ago", or "Active now" within the last few minutes. */
export function lastSeen(date: string, now = Date.now()) {
  const elapsed = now - Date.parse(date)
  // lastSeenAt moves in steps of a few minutes.
  if (elapsed < 5 * 60_000) return "Active now"
  const format = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" })
  for (const [unit, size] of units) {
    if (elapsed >= size) return format.format(-Math.floor(elapsed / size), unit)
  }
  return "Active now"
}

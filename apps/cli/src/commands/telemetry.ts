import { disabledBy, saveSettings, settingsFile } from "@def9/telemetry"

const page = "https://def9.dev/docs/telemetry"

function describe() {
  const reason = disabledBy()
  return reason
    ? `Usage data is off (${reason}).`
    : "Usage data is on. It's anonymous."
}

/** Shows or changes whether this computer reports usage. */
export function telemetry(action: "status" | "enable" | "disable") {
  if (action !== "status" && !saveSettings({ enabled: action === "enable" }))
    throw new Error(
      `Def9 can't write ${settingsFile()}. Set DEF9_TELEMETRY_DISABLED=1 to turn usage data off.`
    )
  console.log(`${describe()}\nWhat Def9 collects: ${page}`)
}

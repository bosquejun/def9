// Blueprint Def9 logo adapted to Unicode half-block cells.
const logo = [
  "    ▄▄████▀▀█▄▄",
  "  ▄███████    ▀█▄",
  " █████████      ▀█             ▄██               ▄▄███   ▄▄████▄",
  "██████████       ▀█            ███               ███▀▀ ▄███▀▀▀███▄",
  "█        ██████████      ▄▄██▄▄███   ▄▄███▄▄   ▄████▄▄ ███     ███",
  "▀▄       ██████████     ████▀▀████  ███▀▀▀███  ▀████▀▀ ███▄   ▄███",
  " ▀▄      ██████████    ███     ███ ███▄▄▄▄▄███   ███    ▀████████",
  "   ▀▄    ██████████    ███     ███ ███▀▀▀▀▀▀▀▀   ███      ▀▀███▀",
  "      ▀▀▀█▀▀▀▀▀▀▀█▀    ▀███▄▄▄████  ███▄▄▄▄██    ███       ███▀    ███",
  "         █     ▄▀        ▀████▀▀██   ▀█████▀▀    ██▀      ███      ███",
  "         █   ▄▀",
  "         █▄▄▀",
] as const

const compactLogo = [
  " ▄▄███▄▄",
  "▄████  █▄",
  "█   █████  def9.",
  " █  █████",
  "   ▀█▀▀▀█",
  "    █▄▄▀",
] as const

export const bannerInset = 2

function fits(art: readonly string[], columns: number) {
  return art.every((line) => line.length + bannerInset < columns)
}

export function bannerLines(columns = 80) {
  if (fits(logo, columns)) return logo
  if (fits(compactLogo, columns)) return compactLogo
  return ["def9."]
}

const band = 10
const speed = 4
const lean = 2
const logoWidth = Math.max(...logo.map((line) => line.length))

export const frameMs = 28
export const sweepFrames = Math.ceil(
  (logoWidth + band + lean * (logo.length - 1)) / speed
)

export function wantsBanner(stream = process.stdout, env = process.env) {
  return Boolean(stream.isTTY) && !env.CI && env.DEF9_CLI_NO_BANNER !== "1"
}

export function wantsBannerStyle(
  stream: NodeJS.WriteStream = process.stdout,
  env = process.env
) {
  return (
    Boolean(stream.isTTY) &&
    !env.CI &&
    env.NO_COLOR === undefined &&
    env.TERM !== "dumb" &&
    Boolean(stream.hasColors?.())
  )
}

export function wantsMotion(env = process.env) {
  return env.DEF9_CLI_NO_ANIMATION !== "1" && env.INK_SCREEN_READER !== "true"
}

export function wantsBannerAnimation(columns: number, env = process.env) {
  return (
    fits(logo, columns) &&
    wantsBanner(process.stdout, env) &&
    wantsBannerStyle(process.stdout, env) &&
    wantsMotion(env)
  )
}

export function bannerLabel(version: string, columns = 80) {
  const label = `Def9 once. Ship everywhere. · v${version}`
  return fits([label], columns) ? label : `v${version}`
}

export function bannerSpacing(columns = 80) {
  return {
    inset: columns >= 12 ? bannerInset : 0,
    captionGap: fits(logo, columns) ? 1 : 0,
  }
}

export function bannerRows(columns = 80, frame = sweepFrames) {
  const lines = bannerLines(columns)
  return lines.map((text, row) => {
    if (lines !== logo || frame >= sweepFrames) return [{ text, dim: false }]

    const start = frame * speed - band - row * lean
    const from = Math.max(0, Math.min(text.length, start))
    const to = Math.max(0, Math.min(text.length, start + band))
    return [
      { text: text.slice(0, from), dim: true },
      { text: text.slice(from, to), dim: false },
      { text: text.slice(to), dim: true },
    ].filter((segment) => segment.text.length > 0)
  })
}

export function ansiBanner(version: string, columns = 80, styled = false) {
  if (process.env.INK_SCREEN_READER === "true") return `Def9 v${version}`
  const lines = bannerLines(columns)
  const label = bannerLabel(version, columns)
  const spacing = bannerSpacing(columns)
  const inset = " ".repeat(spacing.inset)
  const caption = styled ? `\u001b[2m${label}\u001b[22m` : label
  return [
    ...lines.map((line) => inset + line),
    ...(spacing.captionGap ? [""] : []),
    inset + caption,
  ].join("\n")
}

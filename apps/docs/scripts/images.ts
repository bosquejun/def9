// Draws the link preview and the PNG icons into public/ from the same blocks,
// colors and artwork as the site. Run it by hand after changing any of them:
//   node scripts/images.ts
// It needs Chrome. Set CHROME to its path if it isn't in the usual place.
import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import {
  BlockTop,
  BlockWalls,
  PuzzlePlaceholder,
} from "@def9/ui/components/block"
import { defaultShape, outlineAround } from "@def9/ui/lib/piece"
import { createElement as h, type ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"

import { places } from "../src/components/home/places.ts"
import { moduleIcons, moduleShapes } from "../src/lib/modules.ts"

const chrome =
  process.env.CHROME ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
const ui = join(import.meta.dirname, "../../../packages/ui")
const output = join(import.meta.dirname, "../public")
const work = mkdtempSync(join(tmpdir(), "def9-images-"))

const read = (path: string) => readFileSync(join(ui, path), "utf8")
const dataUrl = (type: string, data: Buffer | string) =>
  `data:${type};base64,${Buffer.from(data).toString("base64")}`
const font = (name: string) =>
  dataUrl(
    "font/woff2",
    readFileSync(
      join(
        ui,
        `node_modules/@fontsource-variable/${name}/files/${name}-latin-wght-normal.woff2`
      )
    )
  )

function open(html: string, ...options: string[]) {
  const page = join(work, "page.html")
  writeFileSync(page, html)
  return execFileSync(
    chrome,
    [
      "--headless",
      "--hide-scrollbars",
      "--force-device-scale-factor=1",
      "--virtual-time-budget=5000",
      `--user-data-dir=${join(work, "profile")}`,
      ...options,
      `file://${page}`,
    ],
    {
      encoding: "utf8",
      maxBuffer: 2 ** 26,
      stdio: ["ignore", "pipe", "ignore"],
    }
  )
}

/** The hero's drawing at its end, with every module in and closed up. */
function plate() {
  const move = (id: string, part: string, children: ReactNode) => {
    const [x, y] = places.find((place) => place.id === id)!.joined
    return h(
      "g",
      { key: `${part}-${id}`, transform: `translate(${x} ${y})` },
      children
    )
  }
  const parts = (["walls", "top"] as const).flatMap((part) =>
    places.map(({ id }) => {
      if (id === "yours") {
        return move(id, part, h(PuzzlePlaceholder, { part, tone: "highlight" }))
      }
      const drawn = {
        shape: moduleShapes[id],
        tone: id === "auth" ? ("accent" as const) : ("neutral" as const),
      }
      return move(
        id,
        part,
        part === "walls"
          ? h(BlockWalls, drawn)
          : h(BlockTop, { ...drawn, icon: moduleIcons[id] })
      )
    })
  )
  const sides = [
    ["admin", 3],
    ["admin", 0],
    ["organizations", 0],
    ["organizations", 1],
    ["auth", 1],
    ["auth", 2],
    ["yours", 2],
    ["yours", 3],
  ] as const
  const guides = [-76, 0, 0, 76].flatMap((offset) =>
    [1, -1].map((slope) => {
      const y = 24 + offset
      return `M-1400 ${y - slope * 700}L1400 ${y + slope * 700}`
    })
  )
  return renderToStaticMarkup(
    h(
      "svg",
      { viewBox: "-170 -100 340 210", className: "plate" },
      h("path", { d: guides.join(""), className: "guides" }),
      parts,
      h("path", {
        d: outlineAround(
          sides.map(([id, side]) => ({
            at: places.find((place) => place.id === id)!.joined,
            shape: id === "yours" ? defaultShape : moduleShapes[id],
            side,
          }))
        ),
        className: "around",
      })
    )
  )
}

const escape = (name: string) => name.replace(/[^\w-]/g, "\\$&")

/** The rules for the color classes that the blocks use, such as `fill-accent`. */
function colors(markup: string) {
  const names = new Set(
    [...markup.matchAll(/class="([^"]+)"/g)].flatMap(([, list]) =>
      list!.split(" ")
    )
  )
  return [...names]
    .map((name) => {
      const found =
        /^(fill|stroke|text)-(?:\((--[\w-]+)\)|([\w-]+))(?:\/(\d+))?$/.exec(
          name
        )
      if (!found) return ""
      const [, kind, variable, color, opacity = "100"] = found
      const property = kind === "text" ? "color" : kind
      return `.${escape(name)} { ${property}: color-mix(in srgb, var(${variable ?? `--${color}`}) ${opacity}%, transparent) }`
    })
    .join("\n")
}

const dark = /\n\.dark \{([\s\S]*?)\n\}/.exec(
  read("src/styles/globals.css")
)![1]!
const drawing = plate()

const preview = `<!doctype html><meta charset="utf-8"><style>
@font-face { font-family: Spartan; font-weight: 100 900; src: url(${font("league-spartan")}) }
@font-face { font-family: Geist; font-weight: 100 900; src: url(${font("geist")}) }
:root { ${dark} }
${colors(drawing)}
* { box-sizing: border-box; margin: 0 }
body { width: 1200px; height: 630px; overflow: hidden; position: relative; background: var(--background); color: var(--foreground); font-family: Geist }
.grid { position: absolute; inset: 0; opacity: .09; background: linear-gradient(to right, var(--sidebar-foreground) 1px, transparent 1px) 0 0 / 30px 30px, linear-gradient(var(--sidebar-foreground) 1px, transparent 1px) 0 0 / 30px 30px; mask-image: linear-gradient(100deg, transparent 25%, #000 75%) }
.plate { position: absolute; left: 634px; top: 142px; width: 560px; overflow: visible }
.plate path { vector-effect: non-scaling-stroke; stroke-width: 1.5 }
.plate svg * { stroke-width: 1.5 }
.guides { fill: none; stroke: var(--sidebar-foreground); stroke-dasharray: 5 8; opacity: .3 }
.plate .around { fill: none; stroke: var(--blueprint-hover); stroke-width: 2.5 }
.logo { position: absolute; left: 50px; top: 38px; height: 92px; filter: brightness(0) invert(1) }
.text { position: absolute; left: 64px; bottom: 64px; width: 540px }
h1 { font: 700 70px/.95 Spartan; letter-spacing: -.025em; white-space: nowrap }
h1 span { display: block; color: var(--muted-foreground) }
p { margin-top: 24px; font-size: 27px; line-height: 1.4; color: var(--sidebar-foreground) }
</style><div class="grid"></div>${drawing}
<img class="logo" src="${dataUrl("image/svg+xml", read("assets/source/def9-wordmark.svg"))}">
<div class="text"><h1><span>Install features.</span>Write what’s yours.</h1>
<p>A TypeScript framework for SaaS apps,<br>with auth, teams and an admin.</p></div>`

const mark = read("assets/source/logo-transparent.svg").replace(
  'width="1296" height="1200" viewBox="0 0 1296 1200"',
  'width="908" height="908" viewBox="202 145 908 908"'
)

/**
 * App icons are the white mark on the brand blue, since they can't be clear.
 * The favicon can, so it keeps the blue mark, like favicon.svg.
 */
const icons = [
  { file: "apple-touch-icon.png", size: 180, mark: 0.82 },
  { file: "icon-192.png", size: 192, mark: 0.82 },
  { file: "icon-512.png", size: 512, mark: 0.82 },
  // Android may crop this one to a circle.
  { file: "icon-maskable-512.png", size: 512, mark: 0.62 },
  { file: "favicon.ico", size: 48, mark: 1, clear: true },
]

/** A page that draws every icon and leaves them as base64 in its text. */
function iconPage() {
  return `<!doctype html><pre></pre><script>
const load = (src) => new Promise((done) => {
  const image = new Image()
  image.onload = () => done(image)
  image.src = src
})
Promise.all([
  load(${JSON.stringify(dataUrl("image/svg+xml", mark.replaceAll("#2563EB", "#fff")))}),
  load(${JSON.stringify(dataUrl("image/svg+xml", mark))}),
]).then(([white, blue]) => {
  document.querySelector("pre").textContent = JSON.stringify(${JSON.stringify(icons)}.map(({ size, mark, clear }) => {
    const canvas = document.createElement("canvas")
    canvas.width = canvas.height = size
    const context = canvas.getContext("2d")
    if (!clear) {
      context.fillStyle = "#2563eb"
      context.fillRect(0, 0, size, size)
    }
    const inner = size * mark
    context.drawImage(clear ? blue : white, (size - inner) / 2, (size - inner) / 2, inner, inner)
    return canvas.toDataURL("image/png").split(",")[1]
  }))
})
</script>`
}

function drawIcons() {
  const page = open(iconPage(), "--dump-dom")
  const drawn = JSON.parse(/<pre>(.+?)<\/pre>/.exec(page)![1]!) as string[]
  icons.forEach(({ file, size }, index) => {
    const png = Buffer.from(drawn[index]!, "base64")
    writeFileSync(
      join(output, file),
      file.endsWith(".ico") ? ico(png, size) : png
    )
  })
}

/** An ICO file is a short header around a PNG. */
function ico(png: Buffer, size: number) {
  const header = Buffer.alloc(22)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(1, 4)
  header.writeUInt8(size, 6)
  header.writeUInt8(size, 7)
  header.writeUInt16LE(1, 10)
  header.writeUInt16LE(32, 12)
  header.writeUInt32LE(png.length, 14)
  header.writeUInt32LE(header.length, 18)
  return Buffer.concat([header, png])
}

try {
  open(
    preview,
    "--window-size=1200,630",
    `--screenshot=${join(output, "social.png")}`
  )
  drawIcons()
} finally {
  rmSync(work, { recursive: true, force: true, maxRetries: 5 })
}

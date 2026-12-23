import assert from "node:assert/strict"
import { readFileSync, readdirSync } from "node:fs"
import { join, basename } from "node:path"
import { test } from "node:test"

import { previewNames } from "../src/lib/previews.ts"

const root = join(import.meta.dirname, "..")
const examples = join(root, "src/components/ui-examples")

for (const file of readdirSync(examples).filter((f) => f.endsWith(".tsx"))) {
  const name = basename(file, ".tsx")
  test("UI preview uses the published source for " + name, () => {
    const source = readFileSync(join(examples, file), "utf8")
    const page = readFileSync(
      join(root, "content/docs/ui", name + ".mdx"),
      "utf8"
    )
    assert.equal(page.match(/<Playground /g)?.length, 1)
    const families = new Set(
      Array.from(
        source.matchAll(/from "@def9\/ui\/components\/([^"]+)"/g),
        ([, family]) => family
      )
    )
    // Icons inside a button or menu identify the action, with no separate demo.
    if (name === "actions" || name === "sidebar") families.delete("icon")
    assert.equal(families.size, 1)
    assert.ok(page.includes('<Playground name="' + name + '">'))
    assert.equal(
      page
        .split('```tsx title="src/examples/' + file + '"\n')[1]
        ?.split("```")[0],
      source
    )
  })
}

test("every example has a preview page that search engines skip", () => {
  const names = readdirSync(join(root, "content/docs/ui"))
    .map((file) => readFileSync(join(root, "content/docs/ui", file), "utf8"))
    .concat(
      readFileSync(join(root, "content/generated/ui/registry.mdx"), "utf8")
    )
    .flatMap((page) =>
      Array.from(
        page.matchAll(/<Playground name="([^"]+)"/g),
        ([, name]) => name
      )
    )
  assert.deepEqual(names.sort(), [...previewNames].sort())
  for (const name of names) {
    const html = readFileSync(join(root, "out/preview", name + ".html"), "utf8")
    assert.match(html, /<meta name="robots" content="noindex"/, name)
  }
  const sitemap = readFileSync(join(root, "out/sitemap.xml"), "utf8")
  assert.doesNotMatch(sitemap, /preview/)
})

test("the docs export every registry entry at both URLs with the CLI's source", () => {
  const read = (file: string) => readFileSync(join(root, file), "utf8")
  const { items } = JSON.parse(read("out/r/registry.json"))
  assert.equal(items.length, 13)
  for (const { name } of items) {
    const raw = read("out/r/" + name + ".json")
    const item = JSON.parse(raw)
    assert.equal(raw, read("out/r/" + item.meta.version + "/" + name + ".json"))
    assert.equal(raw, read("../cli/dist/registry/" + name + ".json"))
    for (const file of item.files) {
      assert.equal(
        file.content,
        read("../../packages/registry/src/" + file.path)
      )
      for (const [, block] of file.content.matchAll(
        /from "\.\.\/(blocks\/[\w-]+)\.tsx"/g
      )) {
        assert.ok(
          item.files.some(
            (entry: { path: string }) => entry.path === block + ".tsx"
          ),
          block
        )
      }
    }
  }
})

test("feedback previews include nonvisual labels and expose one loading status", () => {
  const preview = (name: string) =>
    readFileSync(join(root, "out/preview", name + ".html"), "utf8").split(
      "</main>"
    )[0]!
  const alerts = preview("status").replaceAll("<!-- -->", "")
  for (const [severity, label] of Object.entries({
    info: "Information",
    success: "Success",
    warning: "Warning",
    error: "Error",
  })) {
    assert.ok(alerts.includes(`data-severity="${severity}"`))
    assert.ok(alerts.includes(`<span class="sr-only">${label}.`))
  }
  assert.doesNotMatch(alerts, /role="alert"/)
  assert.doesNotMatch(alerts, /<svg\b/)
  const skeleton = preview("skeleton")
  assert.equal(skeleton.match(/role="status"/g)?.length, 1)
  const shapes = skeleton.match(/<div [^>]*data-slot="skeleton"[^>]*>/g) ?? []
  assert.ok(shapes.length > 1)
  for (const shape of shapes) assert.match(shape, /aria-hidden="true"/)
})

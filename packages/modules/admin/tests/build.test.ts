import assert from "node:assert/strict"
import { mkdtemp, readdir, readFile, realpath, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import admin from "@def9/admin"
import auth from "@def9/auth"
import { defineConfig } from "@def9/core"
import { buildAdmin } from "@def9/core/server"

import { notes } from "./support/notes.ts"

// Def9 finds admin files with a hook that only Node has.
const options = { skip: "Bun" in globalThis, timeout: 60_000 }

test(
  "the build joins the modules' screens into one browser app",
  options,
  async (t) => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "def9 admin ")))
    t.after(() => rm(root, { recursive: true, force: true }))
    const config = defineConfig({
      modules: [
        auth(),
        notes(),
        admin({ path: "/manage", title: "</title><script>alert(1)</script>" }),
      ],
    })
    assert.equal(await buildAdmin(config, root), "/manage")

    const directory = join(root, "dist", "admin-app")
    const html = await readFile(join(directory, "index.html"), "utf8")
    assert.match(html, /src="\/manage\/assets\//)
    assert.doesNotMatch(html, /<script>/)
    assert.match(
      html,
      /rel="stylesheet"[^>]*href="\/manage\/assets\/[^"]+\.css"/
    )
    assert.match(html, /class="app-shell def9-splash" role="status"/)
    assert.match(html, /rel="manifest" href="\/manage\/manifest\.webmanifest"/)
    assert.match(
      html,
      /rel="icon" type="image\/svg\+xml" href="\/manage\/favicon\.svg"/
    )

    const manifest = JSON.parse(
      await readFile(join(directory, "manifest.webmanifest"), "utf8")
    )
    assert.equal(manifest.name, "</title><script>alert(1)</script>")
    assert.equal(manifest.start_url, "./")
    assert.deepEqual(manifest.icons, [
      { src: "./favicon.svg", sizes: "any", type: "image/svg+xml" },
    ])
    assert.match(
      await readFile(join(directory, "favicon.svg"), "utf8"),
      /<svg /
    )

    const files = await readdir(join(directory, "assets"))
    const read = async (extension: string) =>
      Promise.all(
        files
          .filter((file) => file.endsWith(extension))
          .map((file) => readFile(join(directory, "assets", file), "utf8"))
      )
    const script = (await read(".js")).join("\n")
    assert.match(script, /Notes of the day/)
    assert.match(script, /Create the first admin/)
    // The modules' server code, and the libraries only it uses, stay out.
    assert.doesNotMatch(script, /argon2|scrypt|registerPermissions|node:sqlite/)
    // A second copy of React or the kit would break hooks and contexts.
    const copies = (text: string) => script.split(text).length - 1
    assert.equal(copies("This contract belongs to no module"), 1)
    assert.equal(
      copies(
        ".__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE="
      ),
      1
    )

    const stylesheets = await read(".css")
    const styles = stylesheets.join("\n")
    assert.match(styles, /\.def9-loader-art[^}]+data:image\/svg\+xml/)
    assert.match(styles, /top:17px/, "a class only the module uses")
    assert.match(styles, /text-error/, "a class only the kit uses")

    // Background images cannot inherit the admin's manually selected theme.
    // Keep the drawing in the DOM and its motion in a lazy, CSP-safe sheet.
    const illustration = stylesheets.find((css) =>
      css.includes(".d9-modules-palette")
    )
    assert.ok(illustration)
    assert.doesNotMatch(illustration, /\.def9-loader-art/)
    assert.doesNotMatch(styles, /\.def9-module-illustration\s*\{[^}]*url\(/)
    assert.match(script, /<g class="d9-modules-palette">/)
    assert.match(script, /stop-color="var\(--d9-top\)"/)
    assert.match(illustration, /--d9-top:\s*var\(--gradient-elevated-start/)
    assert.match(illustration, /--d9-ink:\s*var\(--sidebar-foreground/)
    assert.match(illustration, /18s linear infinite/)
    assert.match(illustration, /prefers-reduced-motion:\s*no-preference/)
  }
)

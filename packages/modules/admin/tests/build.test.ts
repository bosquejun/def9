import assert from "node:assert/strict"
import { mkdtemp, readdir, readFile, realpath, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import admin from "@def9/admin"
import auth from "@def9/auth"
import { defineConfig } from "def9"
import { buildAdmin } from "def9/server"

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

    const styles = (await read(".css")).join("\n")
    assert.match(styles, /top:17px/, "a class only the module uses")
    assert.match(styles, /text-error/, "a class only the kit uses")
  }
)

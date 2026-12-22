import { mkdir, readFile, readdir, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { registryItemSchema, registrySchema } from "shadcn/schema"
import { z } from "zod"

const source = join(import.meta.dirname, "src")

const descriptions: Record<string, string> = {
  "page-header": "Give a page a title, description and optional actions.",
  "stats-cards": "Display a group of labelled totals.",
  "filter-bar": "Connect a labelled search field to list state.",
  "resource-table": "Render typed rows with client-side pagination.",
  "resource-form": "Create or rename one record with pending and error states.",
  "empty-results": "Distinguish an empty collection from an empty search.",
  "detail-panel": "Display labelled record values.",
  "delete-confirmation": "Keep a confirmation open if the delete fails.",
  "permission-gate":
    "Show an action based on a permission supplied by the caller.",
  "settings-section": "Group related controls under a fieldset legend.",
  resources: "Search, create, rename and delete tasks.",
  users: "Change a team member’s role and preview a restricted view.",
  settings:
    "Validate a workspace name, change notification settings and discard a draft.",
}

export async function buildRegistry(
  version: string,
  output: string,
  siteUrl = "https://def9.dev"
) {
  const files = new Map<string, string>()
  for (const folder of ["blocks", "templates"]) {
    for (const name of (await readdir(join(source, folder))).sort()) {
      if (name.endsWith(".tsx"))
        files.set(
          folder + "/" + name,
          await readFile(join(source, folder, name), "utf8")
        )
    }
  }
  const items = []
  const panels: string[] = []
  const links: string[] = []
  for (const [path, content] of files) {
    const name = path.split("/")[1].replace(/\.tsx$/, "")
    const title = name
      .replaceAll("-", " ")
      .replace(/^./, (s) => s.toUpperCase())
    const description = z.string().min(1).parse(descriptions[name])
    const imports = Array.from(
      content.matchAll(/from "\.\.\/(blocks\/[\w-]+\.tsx)"/g),
      (m) => m[1]
    )
    const item = registryItemSchema.parse({
      name,
      title,
      description,
      type: "registry:block",
      meta: {
        version,
        kind: path.startsWith("blocks/") ? "block" : "template",
      },
      dependencies: [content, ...imports.map((key) => files.get(key))].some(
        (s) => s?.includes("@def9/ui")
      )
        ? ["@def9/ui@" + version]
        : [],
      files: [path, ...imports].map((key) => ({
        type: "registry:file",
        path: key,
        target: "src/components/def9/" + key,
        content: z.string().min(1).parse(files.get(key)),
      })),
    })
    for (const directory of [output, join(output, version)]) {
      await mkdir(directory, { recursive: true })
      await writeFile(
        join(directory, name + ".json"),
        JSON.stringify(
          {
            $schema: "https://ui.shadcn.com/schema/registry-item.json",
            ...item,
          },
          null,
          2
        ) + "\n"
      )
    }
    items.push({
      ...item,
      files: item.files?.map(({ path, target, type }) => ({
        path,
        target,
        type,
      })),
    })
    const url = "/r/" + version + "/" + name + ".json"
    if (path.startsWith("blocks/"))
      links.push("| [" + title + "](" + url + ") | " + description + " |")
    else
      panels.push(
        "## " +
          title +
          "\n\n" +
          description +
          " [Registry JSON](" +
          url +
          ')\n\n<Playground name="' +
          name +
          '">\n\n' +
          item
            .files!.map(
              (file) =>
                '```tsx title="' + file.target + '"\n' + file.content + "```"
            )
            .join("\n\n") +
          "\n\n</Playground>"
      )
  }
  const index = registrySchema.parse({ name: "def9", homepage: siteUrl, items })
  await writeFile(
    join(output, "registry.json"),
    JSON.stringify(index, null, 2) + "\n"
  )
  return ["| Block | Use |", "| --- | --- |", ...links, "", ...panels].join(
    "\n"
  )
}

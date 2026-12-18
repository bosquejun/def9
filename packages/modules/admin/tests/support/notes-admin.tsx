// Browser code. The tests only bundle it and never import it.
import { defineAdmin, TextField, useModule } from "@def9/admin-kit"

import { contract } from "./notes.ts"

document.title = "notes ran"

function Widget() {
  const { id } = useModule(contract)
  return <p className="top-[17px]">{id}</p>
}

const notesAdmin = defineAdmin(contract, {
  nav: { label: "Notes of the day" },
  pages: { "/": async () => ({ default: () => <p>{typeof TextField}</p> }) },
  widgets: [{ slot: "home", component: Widget }],
})

export default notesAdmin

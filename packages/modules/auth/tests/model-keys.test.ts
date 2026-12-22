import assert from "node:assert/strict"
import { test } from "node:test"

import auth from "@def9/auth"
import { openTestDatabase } from "@def9/test-support"

import { planChanges } from "../../../def9/dist/schema/plan.js"
import { modelTables } from "../../../def9/dist/schema/tables.js"
import { registeredModels } from "../../../def9/dist/server/model.js"
import migrations from "../dist/server/migrations.js"
import "../dist/server/models.js"

test("auth's migrations make the keys and indexes its models declare", async (t) => {
  const store = await openTestDatabase()
  t.after(() => store.close())
  await store.migrate({ getMigrations: async () => migrations })
  const models = registeredModels(auth)
  assert.ok(models.length > 5)
  const wanted = modelTables(models, store.codecs)
  assert.deepEqual(planChanges(await store.describeTables(), wanted), {
    changes: [],
    notes: [],
  })
})

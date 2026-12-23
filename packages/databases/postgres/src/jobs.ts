import type { JobProvider, JobStore, StoredJob } from "@def9/core/adapters"
import type { Migration } from "@def9/core/migrations"
import { sql, type Kysely } from "kysely"

import { postgresDb } from "./provider.ts"

type JobTables = {
  def9_jobs: {
    id: string
    name: string
    input: string
    runAt: number
    maxAttempts: number
    attempts: number
    status: "queued" | "running" | "failed"
    leaseUntil: number
    error: string | null
  }
  def9_job_schedules: { name: string; lastSlot: number }
}

/** The job store's tables. Applied statements never change, so add new migrations instead. */
const migrations: Record<string, Migration> = {
  "0001_init": {
    async up(db: Kysely<unknown>) {
      await db.schema
        .createTable("def9_jobs")
        .addColumn("id", "text", (column) => column.primaryKey())
        .addColumn("name", "text", (column) => column.notNull())
        .addColumn("input", "text", (column) => column.notNull())
        .addColumn("runAt", "integer", (column) => column.notNull())
        .addColumn("maxAttempts", "integer", (column) => column.notNull())
        .addColumn("attempts", "integer", (column) => column.notNull())
        .addColumn("status", "text", (column) => column.notNull())
        .addColumn("leaseUntil", "integer", (column) => column.notNull())
        .addColumn("error", "text")
        .execute()
      await db.schema
        .createIndex("def9_jobs_status_runAt")
        .on("def9_jobs")
        .columns(["status", "runAt"])
        .execute()
      await db.schema
        .createTable("def9_job_schedules")
        .addColumn("name", "text", (column) => column.primaryKey())
        .addColumn("lastSlot", "integer", (column) => column.notNull())
        .execute()
    },
    async down(db: Kysely<unknown>) {
      await db.schema.dropTable("def9_job_schedules").execute()
      await db.schema.dropTable("def9_jobs").execute()
    },
  },
}

function openStore(db: Kysely<JobTables>): JobStore {
  const current = (id: string, attempt: number) =>
    db
      .updateTable("def9_jobs")
      .where("id", "=", id)
      .where("attempts", "=", attempt)
  return {
    async enqueue(job) {
      await db
        .insertInto("def9_jobs")
        .values({
          id: job.id,
          name: job.name,
          input: JSON.stringify(job.input),
          runAt: job.runAt,
          maxAttempts: job.maxAttempts,
          attempts: 0,
          status: "queued",
          leaseUntil: 0,
          error: null,
        })
        .execute()
    },
    async claim({ now, limit, leaseMs, names }) {
      if (!names.length || limit < 1) return []
      // Skips the jobs that another claim is taking at the same moment.
      const rows = await db
        .with(
          (cte) => cte("due").materialized(),
          (query) =>
            query
              .selectFrom("def9_jobs")
              .select("id")
              .where("name", "in", names)
              .where((where) =>
                where.or([
                  where.and([
                    where("status", "=", "queued"),
                    where("runAt", "<=", now),
                  ]),
                  where.and([
                    where("status", "=", "running"),
                    where("leaseUntil", "<=", now),
                  ]),
                ])
              )
              .orderBy("runAt")
              .limit(limit)
              .forUpdate()
              .skipLocked()
        )
        .updateTable("def9_jobs")
        .set({
          status: "running",
          attempts: sql<number>`attempts + 1`,
          leaseUntil: now + leaseMs,
        })
        .where("id", "in", (query) => query.selectFrom("due").select("id"))
        .returning(["id", "name", "input", "runAt", "maxAttempts", "attempts"])
        .execute()
      return rows
        .map((row): StoredJob => ({ ...row, input: JSON.parse(row.input) }))
        .sort((a, b) => a.runAt - b.runAt)
    },
    async complete(id, attempt) {
      await db
        .deleteFrom("def9_jobs")
        .where("id", "=", id)
        .where("attempts", "=", attempt)
        .execute()
    },
    async retry(id, attempt, { runAt, error }) {
      await current(id, attempt)
        .set({ status: "queued", runAt, error, leaseUntil: 0 })
        .execute()
    },
    async fail(id, attempt, { error }) {
      await current(id, attempt).set({ status: "failed", error }).execute()
    },
    async claimSchedule(name, slot) {
      const row = await db
        .insertInto("def9_job_schedules")
        .values({ name, lastSlot: slot })
        .onConflict((conflict) =>
          conflict
            .column("name")
            .doUpdateSet({ lastSlot: slot })
            .where("def9_job_schedules.lastSlot", "<", slot)
        )
        .returning("name")
        .executeTakeFirst()
      return row !== undefined
    },
  }
}

/**
 * Keeps jobs in the app's Postgres database, so they survive restarts. Its
 * tables come with their own migrations, in the `def9_jobs_migrations` ledger.
 */
export function postgresJobs(): JobProvider {
  return {
    migrations: { getMigrations: async () => migrations },
    open({ database }) {
      if (!database) {
        throw new Error(
          "postgresJobs() keeps jobs in the app's database. Set database: postgres() in the config."
        )
      }
      return openStore(postgresDb<JobTables>(database))
    },
  }
}

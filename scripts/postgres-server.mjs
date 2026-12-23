// Starts a throwaway Postgres server in Docker, for tests and checks.
import { execFileSync } from "node:child_process"
import { randomBytes } from "node:crypto"

const image =
  "postgres:17-alpine@sha256:84962f84a57fd2e6333de040999ad81cb6497e10bbf428579955fec06c5db325"
const docker = (...args) =>
  execFileSync("docker", args, { encoding: "utf8" }).trim()

/** Starts a server that forgets everything when it stops. */
export async function startPostgres() {
  const password = randomBytes(16).toString("hex")
  const container = docker(
    "run",
    "--detach",
    "--rm",
    "--publish=127.0.0.1::5432",
    `--env=POSTGRES_PASSWORD=${password}`,
    "--tmpfs=/var/lib/postgresql/data",
    image,
    // Safe here, because nothing has to survive a crash.
    ...["-c", "fsync=off", "-c", "max_connections=300"]
  )
  const stop = () => docker("stop", "--time=1", container)
  try {
    const [address] = docker("port", container, "5432").split("\n")
    const deadline = Date.now() + 30_000
    // The image restarts the server once, and only then listens on TCP.
    while (true) {
      try {
        docker("exec", container, "pg_isready", "--host=127.0.0.1", "--quiet")
        break
      } catch (error) {
        if (Date.now() > deadline) throw error
        await new Promise((resolve) => setTimeout(resolve, 200))
      }
    }
    return {
      url: `postgres://postgres:${password}@${address}/postgres`,
      /** Runs one of Postgres's own tools inside the container. */
      tool: (...args) => docker("exec", container, ...args),
      stop,
    }
  } catch (error) {
    stop()
    throw error
  }
}

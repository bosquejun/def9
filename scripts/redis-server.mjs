// Starts a throwaway Redis server in Docker, with an HTTP server in front that
// answers like Upstash's REST API, for tests.
import { execFileSync } from "node:child_process"
import { randomBytes } from "node:crypto"

const redisImage =
  "redis:8-alpine@sha256:7c001f908c1ff6b7cb87fabf75dce17abea4de0f4a4a1e26d94a43a7c2a4ddb2"
const restImage =
  "hiett/serverless-redis-http@sha256:5b0bb9239fce53abf87b2018a7a0deb9ec7bd900c5360738fe5fbeeb426f9150"
const docker = (...args) =>
  execFileSync("docker", args, { encoding: "utf8" }).trim()

async function waitFor(isReady) {
  const deadline = Date.now() + 30_000
  while (!(await isReady().catch(() => false))) {
    if (Date.now() > deadline) throw new Error("The server did not start")
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
}

/** Starts servers that forget everything when they stop. */
export async function startRedis() {
  const password = randomBytes(16).toString("hex")
  const token = randomBytes(16).toString("hex")
  const containers = []
  const stop = () => {
    for (const container of containers.splice(0).reverse())
      docker("stop", "--time=1", container)
  }
  try {
    const redis = docker(
      ...["run", "--detach", "--rm"],
      ...["--publish=127.0.0.1::6379", "--publish=127.0.0.1::80"],
      redisImage,
      ...["redis-server", "--requirepass", password, "--save", ""]
    )
    containers.push(redis)
    const [address] = docker("port", redis, "6379").split("\n")
    const [restAddress] = docker("port", redis, "80").split("\n")
    await waitFor(async () =>
      docker(
        ...["exec", "--env", `REDISCLI_AUTH=${password}`, redis],
        ...["redis-cli", "ping"]
      ).includes("PONG")
    )
    containers.push(
      docker(
        ...["run", "--detach", "--rm", `--network=container:${redis}`],
        "--env=SRH_MODE=env",
        `--env=SRH_TOKEN=${token}`,
        `--env=SRH_CONNECTION_STRING=redis://:${password}@127.0.0.1:6379`,
        restImage
      )
    )
    const restUrl = `http://${restAddress}`
    await waitFor(async () => (await fetch(restUrl)).status > 0)
    return {
      url: `redis://:${password}@${address}`,
      restUrl,
      token,
      stop,
    }
  } catch (error) {
    stop()
    throw error
  }
}

// Reads what an agent did from Claude Code's stream-json output.
import { readFileSync } from "node:fs"
import { resolve } from "node:path"

/** Where Def9 explains itself, by the name the results use. */
const sources = {
  "bundled docs": /node_modules\/@def9\b.*\bdocs\b/s,
  READMEs: /node_modules\/@def9\b.*README\.md/is,
  types: /node_modules\/@def9\b.*\.d\.ts\b/s,
  "compiled code": /node_modules\/@def9\b.*\.js\b/s,
}
const page =
  /https?:\/\/(?:[\w-]+\.)*(?:def9\.dev|github(?:usercontent)?\.com\/bosquejun)[^\s"'\\)]*/g

/**
 * What each read could have opened: a command with the folder it ran in, or
 * another tool's input. Writing a file that mentions a source doesn't count.
 */
function readsIn(uses, app) {
  let cwd = app
  return uses.flatMap(({ name, input }) => {
    if (name !== "Bash")
      return ["Read", "Grep", "Glob"].includes(name)
        ? [JSON.stringify(input)]
        : []
    const [, folder] = /\bcd "?([^\s"&;]+)/.exec(input.command) ?? []
    if (folder) cwd = resolve(cwd, folder)
    return [`${cwd} ${input.command}`]
  })
}

/** Summarizes a transcript: what it used, what it was refused, what it cost. */
export function readTranscript(file) {
  const messages = readFileSync(file, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line))
  const start = messages.find(({ subtype }) => subtype === "init")
  const result = messages.findLast(({ type }) => type === "result")
  const refusals = messages.filter(
    ({ subtype }) => subtype === "permission_denied"
  )
  const refused = new Set(refusals.map(({ tool_use_id }) => tool_use_id))
  const uses = messages
    .filter(({ type }) => type === "assistant")
    .flatMap(({ message }) => message.content)
    .filter(({ type, id }) => type === "tool_use" && !refused.has(id))
  const commands = uses
    .filter(({ name }) => name === "Bash")
    .map(({ input }) => input.command)
  const reads = readsIn(uses, start?.cwd ?? "/")
  const opened = Object.fromEntries(
    Object.entries(sources).map(([name, pattern]) => [
      name,
      reads.filter((text) => pattern.test(text)).length,
    ])
  )
  const fetched = uses
    .filter(({ name }) => name === "WebFetch" || name === "Bash")
    .flatMap(({ input }) => (input.url ?? input.command).match(page) ?? [])
  const matching = (pattern) =>
    commands.filter((command) => pattern.test(command)).length

  return {
    model: start?.model,
    claudeCode: start?.claude_code_version,
    // What a run must not have: the developer's own setup.
    mcpServers: start?.mcp_servers,
    plugins: start?.plugins?.filter(({ path }) => path !== "builtin"),
    finished: result?.subtype === "success" && !result.is_error,
    limited: messages.some(
      ({ type, rate_limit_info }) =>
        type === "rate_limit_event" && rate_limit_info?.status === "rejected"
    ),
    answer: result?.result,
    // How many reads or commands touched each source in node_modules.
    opened,
    pages: [...new Set(fetched)],
    searches: uses
      .filter(({ name }) => name === "WebSearch")
      .map(({ input }) => input.query),
    ran: {
      "def9 check": matching(/\bdef9 check\b/),
      "def9 build": matching(/\bdef9 build\b|npm run build\b/),
      "the app": matching(/npm (?:run dev|start)\b|def9 develop\b|server\.js/),
      requests: matching(/\bcurl\b|\bfetch\(/),
    },
    refused: refusals.map(
      ({ tool_name, message }) => `${tool_name}: ${message ?? ""}`
    ),
    usage: {
      turns: result?.num_turns,
      toolCalls: uses.length,
      // Claude Code's estimate at API prices. A plan isn't charged this.
      costUsd: result?.total_cost_usd,
      models: Object.fromEntries(
        Object.entries(result?.modelUsage ?? {}).map(([model, used]) => [
          model,
          {
            input: used.inputTokens,
            cacheRead: used.cacheReadInputTokens,
            cacheWrite: used.cacheCreationInputTokens,
            output: used.outputTokens,
          },
        ])
      ),
    },
  }
}

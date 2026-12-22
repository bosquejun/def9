// Reads what an agent did from Claude Code's stream-json output.
import { readFileSync } from "node:fs"

/** Where Def9 explains itself, by the name the results use, best first. */
const sources = [
  ["bundled docs", /node_modules\/@def9\/[\w-]+\/(?:dist\/)?docs\b/],
  ["package README", /node_modules\/@def9\/[^\s"']*README\.md/i],
  ["package types", /node_modules\/@def9\/[^\s"']*\.d\.ts/],
  ["package code", /node_modules\/@def9\b/],
  ["def9.dev", /\bdef9\.dev\b/],
  ["repository (refused)", /github(?:usercontent)?\.com\/bosquejun\/def9/],
]

/** Summarizes a transcript: what it used, what it was refused, what it cost. */
export function readTranscript(file) {
  const messages = readFileSync(file, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line))
  const start = messages.find(({ subtype }) => subtype === "init")
  const result = messages.findLast(({ type }) => type === "result")
  const uses = messages
    .filter(({ type }) => type === "assistant")
    .flatMap(({ message }) => message.content)
    .filter(({ type }) => type === "tool_use")
  const commands = uses
    .filter(({ name }) => name === "Bash")
    .map(({ input }) => input.command)
  // Writing a file that mentions a source isn't reading it.
  const reads = uses
    .filter(({ name }) => !["Edit", "Write"].includes(name))
    .map(({ input }) => JSON.stringify(input))
  const opened = {}
  for (const read of reads) {
    const [name] = sources.find(([, pattern]) => pattern.test(read)) ?? []
    if (name) opened[name] = (opened[name] ?? 0) + 1
  }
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
    opened,
    searches: uses
      .filter(({ name }) => name === "WebSearch")
      .map(({ input }) => input.query),
    ran: {
      "def9 check": matching(/\bdef9 check\b/),
      "def9 build": matching(/\bdef9 build\b|npm run build\b/),
      "the app": matching(/npm (?:run dev|start)\b|def9 develop\b|server\.js/),
      requests: matching(/\bcurl\b|\bfetch\(/),
    },
    refused: messages
      .filter(({ subtype }) => subtype === "permission_denied")
      .map(({ tool_name, message }) => `${tool_name}: ${message ?? ""}`),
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

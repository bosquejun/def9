# How comparable frameworks equip coding agents

Type: research
Status: resolved

## Question

What do comparable TypeScript frameworks and libraries ship so that coding agents write correct code with them? Cover `AGENTS.md` or similar files in new projects, docs bundled in npm packages, installable skills and plugins, docs MCP servers, and third-party indexes such as Context7.

For each, say how an agent finds it, what upkeep it needs, and any evidence that it helps.

## Answer

Next.js and Convex both ship their docs inside the npm package and add a short block to `AGENTS.md` that points to them. That pair has the best published evidence and needs no hosting. It helps cheaper models most, and nearly all the evidence comes from vendors testing their own product.

- Agents rarely look for docs unprompted, so `llms.txt` alone is weak.
- Skills, docs MCP servers and Context7 need a setup step from the user. No test was found that compares a docs MCP server with bundled docs.
- The static docs site can't host an MCP server, because MCP needs HTTP POST.
- A 30-run test of whether an agent can write a working module would cost about $50, by estimate.

Full findings, sources and comparison table: [How comparable frameworks equip coding agents](https://github.com/bosquejun/def9/blob/research/agent-support/.scratch/discoverability/research/03-agent-support.md).

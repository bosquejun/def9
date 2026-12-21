import { createMDX } from "fumadocs-mdx/next"

/** @type {import("next").NextConfig} */
const config = {
  // Plain files that any host can serve. Search runs in the browser.
  output: "export",
  reactStrictMode: true,
  // The repository root has the only AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
}

export default createMDX()(config)

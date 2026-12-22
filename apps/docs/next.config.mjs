import { createMDX } from "fumadocs-mdx/next"

/** @type {import("next").NextConfig} */
const config = {
  // Plain files that any host can serve. Search runs in the browser.
  output: "export",
  // The export has a file at each page's .md address. The development server
  // has none, and would look for a page with that name.
  ...(process.env.NODE_ENV === "development" && {
    rewrites: async () => [
      { source: "/docs/:path*.md", destination: "/llms.mdx/docs/:path*.md" },
    ],
  }),
  reactStrictMode: true,
  // The repository root has the only AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
}

export default createMDX()(config)

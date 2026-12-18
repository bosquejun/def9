import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // The page and the API share an origin, as they would in production, so
    // the session cookie and Def9's origin check work without any setup.
    proxy: {
      "/api": process.env.DEF9_WEB_API_URL ?? "http://127.0.0.1:39490",
    },
  },
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "./src"),
    },
  },
})

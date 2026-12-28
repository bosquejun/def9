import { defineConfig } from "vite"
import tailwind from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"

export default defineConfig({
  base: "/billing/",
  plugins: [react(), tailwind()],
  build: { outDir: "../dist/pages", emptyOutDir: true },
})

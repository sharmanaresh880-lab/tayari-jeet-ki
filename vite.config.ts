import { defineConfig, loadEnv } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import netlify from "@netlify/vite-plugin-tanstack-start";

export default defineConfig(({ mode, command }) => {
  // Make .env values (including server-only secrets such as SUPABASE_SERVICE_ROLE_KEY and
  // ANTHROPIC_API_KEY) available to server functions as process.env during local development.
  // Only VITE_* values are ever put into the browser bundle. Real environment variables win.
  const fileEnv = loadEnv(mode, process.cwd(), "");
  for (const [key, value] of Object.entries(fileEnv)) {
    if (process.env[key] === undefined) process.env[key] = value;
  }

  return {
    server: { port: 8080 },
    resolve: {
      dedupe: ["react", "react-dom", "@tanstack/react-router", "@tanstack/react-query"],
    },
    plugins: [
      tsConfigPaths(),
      // src/server.ts wraps the TanStack Start server entry with a friendly error page.
      tanstackStart({ server: { entry: "server" } }),
      // Builds the server functions as Netlify Functions. Build-only: its local
      // emulation (Deno edge functions) crashes `vite dev` on this machine.
      ...(command === "build" && process.env.NETLIFY ? [netlify()] : []),
      viteReact(),
      tailwindcss(),
    ],
  };
});

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import process from "node:process";
import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";

const host = process.env.TAURI_DEV_HOST;

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  build: {
    // hls.js (about 580 kB) is the only larger piece: it loads when a video starts, not at startup.
    chunkSizeWarningLimit: 600,
    rolldownOptions: {
      output: {
        // The libraries every screen needs, apart from the app's own code. The files are local,
        // so this is about keeping each piece under the size warning, not about caching.
        codeSplitting: {
          groups: [
            { name: "react", test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/ },
            { name: "jellyfin", test: /node_modules[\\/](@jellyfin|axios)[\\/]/ },
          ],
        },
      },
    },
  },
  // Keep Rust compiler errors visible during `tauri dev`.
  clearScreen: false,
  server: {
    // Tauri expects this exact port.
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host ? { protocol: "ws", host, port: 1421 } : undefined,
    watch: { ignored: ["**/src-tauri/**"] },
  },
});

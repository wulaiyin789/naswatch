import { samplePayload } from "./sample.mjs";
import { defineConfig } from "vite";
import tailwind from "@tailwindcss/vite";
export default defineConfig({
  plugins: [
    tailwind(),
    {
      name: "naswatch-local-preview",
      apply: "serve",
      transformIndexHtml() {
        return [{
          tag: "script",
          children: "window.__sample=" + samplePayload(),
          injectTo: "head-prepend",
        }];
      },
    },
  ],
  server: {
    fs: {
      deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/{data,telemetry,history}/**"],
    },
  },
  build: {
    copyPublicDir: false,
    rollupOptions: {
      output: { entryFileNames: "ui.js", assetFileNames: "ui.[ext]" },
    },
  },
});

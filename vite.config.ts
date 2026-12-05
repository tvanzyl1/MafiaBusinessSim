import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const { version } = JSON.parse(
  readFileSync(new URL("./package.json", import.meta.url), "utf8"),
) as { version: string };
const buildId =
  process.env.GITHUB_SHA?.slice(0, 12) ??
  createHash("sha256")
    .update(`${version}:${Date.now()}`)
    .digest("hex")
    .slice(0, 12);
const versionManifest: Plugin = {
  name: "version-manifest",
  generateBundle() {
    this.emitFile({
      type: "asset",
      fileName: "version.json",
      source: JSON.stringify({
        appVersion: version,
        buildId,
        schemaVersion: 10,
      }),
    });
  },
};

export default defineConfig({
  base: "./",
  plugins: [react(), versionManifest],
  define: {
    __APP_VERSION__: JSON.stringify(version),
    __BUILD_ID__: JSON.stringify(buildId),
    __SCHEMA_VERSION__: "10",
  },
  build: {
    manifest: true,
    rollupOptions: {
      output: {
        entryFileNames: "assets/[name]-[hash].js",
        chunkFileNames: "assets/[name]-[hash].js",
        assetFileNames: "assets/[name]-[hash][extname]",
      },
    },
  },
});

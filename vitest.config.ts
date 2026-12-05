import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  define: {
    __APP_VERSION__: '"0.1.0"',
    __BUILD_ID__: '"test-build"',
    __SCHEMA_VERSION__: "13",
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["tests/unit/**/*.test.ts"],
          environment: "node",
        },
      },
      {
        extends: true,
        test: {
          name: "ui",
          include: ["tests/ui/**/*.test.tsx"],
          environment: "jsdom",
          setupFiles: ["./tests/setup.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          include: [
            "tests/integration/**/*.test.ts",
            "tests/persistence/**/*.test.ts",
          ],
          environment: "node",
        },
      },
      {
        extends: true,
        test: {
          name: "simulation",
          include: ["tests/simulation/*.test.ts"],
          environment: "node",
        },
      },
      {
        extends: true,
        test: {
          name: "simulation-full",
          include: ["tests/simulation/full/**/*.test.ts"],
          environment: "node",
        },
      },
    ],
  },
});

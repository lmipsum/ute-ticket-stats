import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      // The browser code and the build's entry point are checked by running the build.
      exclude: ["src/client/**", "src/build.ts"],
      reporter: ["text-summary", "text"],
      // Below the floor fails: raise it as coverage grows, never lower it.
      thresholds: { statements: 98, branches: 82, functions: 100, lines: 99 },
    },
  },
});

import { defineConfig } from "vitest/config";

// Stryker runs only the simulation tests. No coverage and no thresholds here.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["src/features/simulation/**/*.test.ts"],
  },
});

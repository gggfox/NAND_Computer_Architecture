const config = {
  testRunner: "vitest",
  vitest: { configFile: "vitest.stryker.config.ts" },
  plugins: ["@stryker-mutator/vitest-runner"],
  mutate: [
    "src/features/simulation/**/*.ts",
    "!src/features/simulation/**/*.test.ts",
    "!src/features/simulation/**/*.fixtures.ts",
    "!src/features/simulation/adapters/engine.worker.ts",
  ],
  coverageAnalysis: "perTest",
  reporters: ["clear-text", "json", "html"],
  jsonReporter: { fileName: "reports/mutation/mutation.json" },
  htmlReporter: { fileName: "reports/mutation/index.html" },
  // TypeScript 7 lacks the API that Stryker uses to rewrite tsconfig. The vitest runner needs no rewrite.
  tsconfigFile: "tsconfig.stryker-unused.json",
  ignorePatterns: [
    "/.claude",
    "/.git",
    "/dist",
    "/e2e",
    "/public",
    "/docs",
    "/secrets",
    "/reports",
    "/coverage",
    "/playwright-report",
  ],
  tempDirName: ".stryker-tmp",
  cleanTempDir: true,
  concurrency: 2,
  timeoutMS: 10_000,
  thresholds: { high: 95, low: 90, break: 90 },
  ignoreStatic: true,
};

export default config;

import { defineConfig } from "vitest/config";

// Logic files in a feature `ui/` folder that have no unit test yet. Their behavior runs in e2e.
// A new `ui/*.ts` file is under the floor below by default. Remove a name here when its test lands.
const CORE_FLOOR = {
  lines: 88,
  statements: 88,
  functions: 85,
  branches: 95,
  perFile: true,
} as const;

const UI_WITHOUT_UNIT_TESTS = [
  "src/features/chip-library/ui/library-dialog.ts",
  "src/features/chip-library/ui/library-view.ts",
  "src/features/chip-library/ui/row-drag.ts",
  "src/features/chip-library/ui/row-menu.ts",
  "src/features/chip-library/ui/track-press.ts",
  "src/features/circuit-editor/ui/name-focus.ts",
  "src/features/circuit-editor/ui/pin-commands.ts",
  "src/features/circuit-editor/ui/render-state-of.ts",
  "src/features/theming/ui/theme-labels.ts",
];

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    coverage: {
      provider: "v8",
      // The JSON reports feed the PR coverage comment in CI; reportOnFailure keeps them when a threshold fails.
      reporter: ["text", "json-summary", "json"],
      reportOnFailure: true,
      include: ["src/**/*.{ts,tsx}"],
      exclude: [
        "**/*.test.ts",
        "**/*.test.tsx",
        "**/*.fixtures.ts",
        "**/adapters/**",
        "**/ui/**/*.tsx",
        "**/ui/use-*.ts",
        "src/shared/ui/**",
        ...UI_WITHOUT_UNIT_TESTS,
        "src/routes/**",
        "src/routeTree.gen.ts",
        "src/i18n/paraglide/**",
      ],
      thresholds: {
        // Global floor: the measured value minus 1 (lines 99.18, statements 99.21, functions 98.66, branches 98.96).
        lines: 98,
        statements: 98,
        functions: 97,
        branches: 97,
        // Global Constraint: simulation (adapters/ excluded above), every feature domain, shared (ui/ excluded above).
        // Checked per file: a glob-wide average would let one weakly tested file hide behind well-tested ones.
        // Glob patterns do not inherit a top-level `perFile`, so each one sets it.
        // The floors for lines, statements and functions are the lowest measured value among the files of the glob.
        "src/features/simulation/**": CORE_FLOOR,
        "src/features/*/domain/**": CORE_FLOOR,
        "src/shared/**/*.ts": CORE_FLOOR,
        // Feature ui files that hold logic (hooks and .tsx components stay out, see the exclude list).
        "src/features/*/ui/**/*.ts": {
          lines: 90,
          statements: 90,
          functions: 90,
          branches: 75,
          perFile: true,
        },
      },
    },
  },
});

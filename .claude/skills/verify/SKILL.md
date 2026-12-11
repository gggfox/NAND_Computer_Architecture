---
name: verify
description: Prove a change works in this repo. Run `pnpm check` and one Playwright e2e spec for the changed flow. Use before you open or update a pull request.
---

# Verify a change

Run these steps from the root of your worktree. Pipe long output through `tail`.

1. Run `pnpm check`. It runs typecheck, lint, stylelint, format check, knip, spell, lint canaries and unit tests.
2. Pick the one e2e spec that covers the changed flow in `e2e/`. Run `pnpm exec playwright test e2e/<name>.spec.ts`.
3. Fix each failure. Run the failed step again.
4. Write the commands and results in the `Test plan` section of the pull request.

## Rules

- Do not bypass hooks.
- Visual snapshots: run `pnpm e2e:visual:docker`. Never commit macOS baselines.
- A UI change that has no e2e spec needs a new spec or a screenshot in the pull request.
- CI runs the full `e2e` and `visual` jobs. Do not run them all locally.

# NAND Computer Architecture

A web app to build a computer from NAND gates. You wire chips on a canvas, run the simulation tick by tick, and save chips for reuse. The app works offline as a PWA. The UI is in English and Spanish.

Stack: TanStack Start, React, TypeScript 7, Vite, Paraglide, Playwright, Vitest.

## Set up

1. Install the Node version in `.nvmrc`.
2. Run `corepack enable`.
3. Run `pnpm install`.
4. Run `pnpm dev`.

## Commands

| Command      | Use                                                                       |
| ------------ | ------------------------------------------------------------------------- |
| `pnpm dev`   | Start the dev server.                                                     |
| `pnpm check` | Run the full gate: typecheck, lint, format, knip, spell, canaries, tests. |
| `pnpm test`  | Run unit tests with coverage thresholds.                                  |
| `pnpm e2e`   | Run Playwright against the production build.                              |
| `pnpm build` | Build the static site.                                                    |

`CLAUDE.md` lists all commands.

## Licence

This project uses the MIT licence. See [`LICENSE`](LICENSE).

## Docs

- [`CLAUDE.md`](CLAUDE.md): rules for agents and contributors.
- [`GLOSSARY.md`](GLOSSARY.md): the terms used in code, issues and docs.
- [`docs/adr/`](docs/adr/): the design decisions.
- [`deploy/README.md`](deploy/README.md): deploy examples.

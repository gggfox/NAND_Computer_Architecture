# Product: NAND Computer Architecture

This file states what the product is for. It uses only facts from the repo: `GLOSSARY.md`, the ADRs in `docs/adr/`, the circuit editor spec in `docs/superpowers/specs/2026-10-29-circuit-editor-design.md`, and the landing page text in `messages/en.json`. Unknown facts are in "Open questions".

## Purpose

A browser app where the user builds a computer from one logic primitive, the NAND gate. The landing page says: "From one gate to a computer" (`landing_tag`). It runs in the browser, also offline, and saves on the device.

The idea follows the Nand2Tetris approach (ADR 1). Every other logic chip is built by the user from NANDs. Each saved chip becomes a part for the next chip.

## Users

The repo names these users.

1. **The owner.** The owner wants to build Nand2Tetris-style circuits on a phone, a tablet or a desktop with little friction, and to share the app publicly (ADR 3, editor spec section 1).
2. **People who build circuits to learn how a computer works.** The landing page shows the path: NAND, logic gates, arithmetic, memory, computer. The owner decided on 2026-12-10 that the main audience is both groups: students in a computer architecture course and hobbyists who build a computer from NAND.
3. **Users of assistive technology and of touch devices.** The editor must work with touch, mouse, keyboard and screen readers (ADR 3, ADR 52).
4. **English and Spanish readers** (ADR 17).

## Goals

1. Let the user build any logic chip from NAND gates and save it as a custom chip.
2. Run the circuit with a tick-based simulation (ADR 2). Same seed and same inputs give the same result (ADR 15).
3. Work on phone, tablet and desktop, and be accessible from the first version (ADR 3, ADR 34).
4. Work offline and install as a PWA (ADR 7).
5. Keep data on the device. The project is the unit of export, import and sharing (ADR 6, ADR 14).
6. Remove repeat work: automatic wire routing, Duplicate, Array, "Suggest wires" and a pins panel (editor spec section 2).
7. Offer the same actions to keyboard and screen-reader users as to pointer users, through a circuit structure view (ADR 52).
8. Offer English and Spanish, with every user string in both (ADR 17).

## Non-goals

From the editor spec section 3. The spec is dated 2026-10-29. Check the code before you rely on a line.

1. Real-time collaboration.
2. Cloud sync and accounts.
3. Share links. ADR 6 says shares are forks; the spec lists the feature as later.
4. Import of Lague's Digital Logic Sim save files.
5. Custom themes. Four fixed themes ship (see `DESIGN.md`).
6. Clock and display parts beyond the built-in clock.

Anti-goals from the same spec: a drag or wire animation that stutters on a mid-range phone, any target smaller than 24 px, and any action that exists only on hover or right-click.

## Principles

1. NAND is the only logic primitive. Built-in parts are limited to non-logic primitives (pins, clock, Split, Merge).
2. Every edit is a typed action (ADR 8).
3. Accessibility is a requirement, not a later task.
4. The URL holds the location. Storage holds the data (ADR 16).

## Open questions for the owner

The owner decided on 2026-12-10: the audience is both students and hobbyists, and the licence is MIT (see `LICENSE`). These questions stay open.

1. What does success look like (for example finished computers, returning users)? The repo has no measure.
2. When do share links start? The spec says "later", with no date.
3. When does cloud sync start? The spec says "later", with no date.
4. Is the public hosting address fixed? Deploy examples are in `deploy/`, and ADR 51 describes staging and production.

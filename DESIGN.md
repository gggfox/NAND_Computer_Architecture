---
name: NAND Computer Architecture
description: A browser app where the user builds a computer from NAND gates. Amber is the default theme.
colors:
  background: "#050505"
  surface: "#111111"
  text: "#f5f3ef"
  text-muted: "#b5b0a8"
  accent: "#ff9800"
  focus-ring: "#5fe3ff"
  signal-high: "#ffb627"
  signal-low: "#6b6258"
  wire: "#8a8178"
  chip-nand: "#ff6a3d"
  chip-text: "#050505"
  chip-text-low: "#ffffff"
  grid: "#1c1915"
typography:
  display:
    fontFamily: "Orbitron Variable, Chakra Petch, system-ui, sans-serif"
    fontSize: "clamp(2.25rem, 1.2rem + 4.6vw, 4.5rem)"
  heading:
    fontFamily: "Orbitron Variable, Chakra Petch, system-ui, sans-serif"
    fontSize: "clamp(1.75rem, 1.2rem + 2.4vw, 2.75rem)"
  title:
    fontFamily: "Orbitron Variable, Chakra Petch, system-ui, sans-serif"
    fontSize: "1.25rem"
  body:
    fontFamily: "Chakra Petch, system-ui, sans-serif"
    fontSize: "1rem"
  small:
    fontFamily: "Chakra Petch, system-ui, sans-serif"
    fontSize: "0.875rem"
rounded:
  control: "0.125rem"
  frame: "0"
  dialog: "0"
  pill: "0.125rem"
  dot: "0.0625rem"
components:
  button:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    padding: "0.5rem 1rem"
    height: "2.75rem"
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.chip-text}"
---

# Design System: NAND Computer Architecture

This file describes the shipped design. It does not propose a redesign. The tokens in `src/features/theming/domain/themes.ts` and `src/styles/global.css` are the source of truth. The front matter above shows the Amber theme only. The full table is in the Colors section.

## Overview

**Creative North Star: "The heads-up display"**

The app looks like a heads-up display (ADR 53). The default theme is Amber. It has black surfaces, an orange accent, a faint grid behind the page, thin frame lines, bevelled corners and uppercase labels.

The same tokens drive the page (CSS custom properties) and the circuit canvas. The canvas reads the colour tokens and `--canvas-corners` (ADR 10, ADR 53). A theme change updates both.

Key characteristics:

- Four themes: `amber` (default), `light`, `dark`, `high-contrast`.
- Colour is data in `themes.ts`. `pnpm tokens` writes `src/features/theming/tokens.css` from it.
- Shape and font tokens live in `src/styles/global.css`. Only Amber changes them.
- The app must work on phone, tablet and desktop, and must be accessible (ADR 3).

## Colors

Each theme sets the same 28 colour tokens on `:root[data-theme="<id>"]`. The default theme is the first id in `themeIds`.

### Roles

- **Background** and **surface**: the page and the panels, dialogs and buttons on it.
- **Text** and **text muted**: body and secondary text.
- **Accent**: control borders, links, primary buttons and frame lines.
- **Focus ring**: the 3 px focus outline.
- **Signal high** and **signal low**: the value on a pin or wire. **Wire** is the colour of an unknown level and of a plain wire.
- **Chip NAND**: the body of a NAND chip. **Chip text** labels it. **Chip text low** labels a low-signal body, because no single colour clears AA on both signal levels.
- **Grid**: the page grid and canvas grid.
- **Wire colours**: eight wire hues (blue, red, orange, yellow, green, teal, purple, pink), each with a normal and a `-muted` form.

### Token values

The test `design-doc.test.ts` checks that this table matches `themes.ts`.

| Token                       | amber     | light     | dark      | high-contrast |
| --------------------------- | --------- | --------- | --------- | ------------- |
| `--color-background`        | `#050505` | `#f3f4f9` | `#0d1017` | `#000000`     |
| `--color-surface`           | `#111111` | `#ffffff` | `#171b27` | `#0b0b0b`     |
| `--color-text`              | `#f5f3ef` | `#14172a` | `#e9ecf6` | `#ffffff`     |
| `--color-text-muted`        | `#b5b0a8` | `#474c66` | `#a6adc4` | `#d6d6d6`     |
| `--color-accent`            | `#ff9800` | `#3a46d6` | `#7f9bff` | `#5fd7ff`     |
| `--color-focus-ring`        | `#5fe3ff` | `#2d3bd0` | `#ffd24a` | `#ffff00`     |
| `--color-signal-high`       | `#ffb627` | `#00451f` | `#38ff88` | `#00ff6a`     |
| `--color-signal-low`        | `#6b6258` | `#858a9f` | `#68729a` | `#5c5cff`     |
| `--color-wire`              | `#8a8178` | `#585d78` | `#8089ad` | `#ffffff`     |
| `--color-chip-nand`         | `#ff6a3d` | `#c92a64` | `#ff5c8d` | `#ff4f9a`     |
| `--color-chip-text`         | `#050505` | `#ffffff` | `#0d1017` | `#000000`     |
| `--color-chip-text-low`     | `#ffffff` | `#14172a` | `#ffffff` | `#ffffff`     |
| `--color-grid`              | `#1c1915` | `#d8dbe8` | `#1e2331` | `#3a3a3a`     |
| `--color-wire-blue`         | `#94b4ff` | `#2354c7` | `#94b4ff` | `#759fff`     |
| `--color-wire-blue-muted`   | `#2d5ed2` | `#6487d8` | `#2d5ed2` | `#1f62ff`     |
| `--color-wire-red`          | `#ff9999` | `#b21f1f` | `#ff9999` | `#ff7575`     |
| `--color-wire-red-muted`    | `#c22929` | `#d86464` | `#c22929` | `#e60000`     |
| `--color-wire-orange`       | `#ff9a4d` | `#8b4a18` | `#ff9a4d` | `#ff7a14`     |
| `--color-wire-orange-muted` | `#9c5621` | `#c87332` | `#9c5621` | `#bd5200`     |
| `--color-wire-yellow`       | `#dbaf00` | `#6c5b13` | `#dbaf00` | `#c79f00`     |
| `--color-wire-yellow-muted` | `#7a671a` | `#9f8728` | `#7a671a` | `#8a6e00`     |
| `--color-wire-green`        | `#00d134` | `#126828` | `#00d134` | `#00bd2f`     |
| `--color-wire-green-muted`  | `#197630` | `#279b44` | `#197630` | `#008521`     |
| `--color-wire-teal`         | `#00ccc5` | `#126461` | `#00ccc5` | `#00b3ad`     |
| `--color-wire-teal-muted`   | `#18726f` | `#269793` | `#18726f` | `#00807b`     |
| `--color-wire-purple`       | `#d79eff` | `#8624cc` | `#d79eff` | `#ca80ff`     |
| `--color-wire-purple-muted` | `#9235d4` | `#ac6cda` | `#9235d4` | `#a424ff`     |
| `--color-wire-pink`         | `#ff8fd0` | `#a91e6f` | `#ff8fd0` | `#ff6bc1`     |
| `--color-wire-pink-muted`   | `#b9277c` | `#d65ca3` | `#b9277c` | `#db0080`     |

### Rules

- **Contrast is tested.** `themes.test.ts` requires text 4.5:1 on background and surface, signals, focus ring and wire 3:1 on background, signal high against signal low 3:1, and chip labels 4.5:1 on their bodies. High contrast text must reach 7:1.
- **No colour literals in CSS.** stylelint rule `scale-unlimited/declaration-strict-value` rejects literal values for any `*color` property, `z-index` and `font-size`. Use a token. The allowed keywords are `currentColor`, `inherit`, `transparent`, `initial` and `unset`.
- **Unknown tokens fail.** `csstools/value-no-unknown-custom-properties` reads `tokens.css` and `global.css`.
- **The theme choice** is stored in `localStorage` under `nand.theme`. With no stored choice, Amber applies. `prefers-contrast: more` gives High contrast.

## Typography

**Display font:** Orbitron Variable (`--font-display`). Amber only.
**Body font:** Chakra Petch, weights 400 and 600 (`--font-body`). Amber only.
**Mono:** `--font-mono`, a system monospace stack.

Light, Dark and High contrast use `system-ui, sans-serif` for body and display. Both fonts are npm packages, so the build stays static and works offline (ADR 18).

| Token                 | Value                                     |
| --------------------- | ----------------------------------------- |
| `--font-size-small`   | `0.875rem`                                |
| `--font-size-title`   | `1.25rem`                                 |
| `--font-size-heading` | `clamp(1.75rem, 1.2rem + 2.4vw, 2.75rem)` |
| `--font-size-display` | `clamp(2.25rem, 1.2rem + 4.6vw, 4.5rem)`  |

Headings use `--heading-case` and `--heading-tracking`. Controls use `--control-case` and `--control-tracking`. In Amber they are uppercase, with tracking `0.04em` for headings and `0.05em` for controls. Other themes use `none` and `normal`. The stylelint plugin `a11y/font-size-is-readable` and the rules against justified text apply.

## Layout

The page is a column with `1rem` padding and `0.75rem` gaps (`.page` in `global.css`). Layouts use logical properties: `csstools/use-logical` is on.

- The editor changes layout at `640px`: below it, the toolbar is compact and the side panels become bottom sheets (ADR 56, `EditorLayout.module.css`).
- The landing page changes layout at `52rem`.
- A coarse pointer (`any-pointer: coarse`) changes the toolbar and the default canvas tool.
- Touch targets are at least `2.75rem` square.

## Elevation & Depth

The system is flat. It uses no shadows. Depth comes from surface colour, `1px` borders, and `--frame-line`. A modal dialog sits on a `rgb(0 0 0 / 50%)` overlay. Stacking uses two tokens: `--z-overlay: 2` and `--z-modal: 10`.

## Shapes

| Token              | Default   | Amber       |
| ------------------ | --------- | ----------- |
| `--radius-control` | `0.5rem`  | `0.125rem`  |
| `--radius-frame`   | `0.5rem`  | `0`         |
| `--radius-dialog`  | `0.75rem` | `0`         |
| `--radius-pill`    | `1rem`    | `0.125rem`  |
| `--radius-dot`     | `50%`     | `0.0625rem` |
| `--canvas-corners` | `round`   | `bevel`     |

In Amber, `--frame-clip` cuts each corner of the toolbar, canvas, side panels, dialogs and landing cards at 45 degrees (`--bevel: 0.625rem`). `--frame-corners` draws an accent line along each cut and `1.5rem` along each edge. `--page-pattern` draws a `3rem` grid. In other themes these three tokens are `none`.

A clipped element cannot show an outline outside itself. A bevelled element that takes focus draws its focus ring inside.

## Components

- **Button** (`src/shared/ui/Button.tsx`): `2.75rem` minimum size, `1px` accent border, surface background. The primary variant fills with the accent and uses chip text colour. The quiet variant has a transparent border. Hover sets opacity `0.85`, press `0.7`, disabled `0.5`. Focus draws a 3 px `--color-focus-ring` outline with `2px` offset.
- **Modal dialog**: `min(28rem, 100%)` wide, at most `90dvh` high, `1px` wire-colour border, `--frame-clip` and `--frame-corners`, title in the display font.
- **Other shared controls** in `src/shared/ui`: menus, popovers, number and search fields, segmented control, filter chip, select. Only this folder imports `react-aria` (ADR 26).
- **Canvas**: a raw Canvas 2D renderer (ADR 20). Chip and pin bodies take their fill from the signal tokens and their labels from the chip-text tokens.

## Motion

`--motion-duration` is `150ms` and becomes `0ms` under `prefers-reduced-motion: reduce`. Stylelint requires a reduced-motion media query (`a11y/media-prefers-reduced-motion`) and bans animation of low-performance properties.

## Do's and Don'ts

Do:

1. Add colours as tokens in `themes.ts`. Run `pnpm tokens`. Add the row to the table above.
2. Check a new token pair against the contrast tests in `themes.test.ts`.
3. Use logical properties and `--radius-*`, `--font-*` and `--frame-*` tokens.
4. Keep every theme legible: signal colours must differ in every theme.

Don't:

1. Do not write a colour, `z-index` or `font-size` literal in a CSS module.
2. Do not edit `tokens.css` by hand. A test compares it with `themes.ts`.
3. Do not remove focus outlines (`a11y/no-outline-none`).
4. Do not use shadows for depth.

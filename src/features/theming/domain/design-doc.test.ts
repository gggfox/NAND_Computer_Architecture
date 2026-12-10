import { readFileSync } from "node:fs";

import { describe, expect, test } from "vitest";

import { themeIds, themes, tokenToCssVar } from "./themes";
import type { ThemeTokens } from "./themes";

const PIPE_SPACES = /\s*\|\s*/gu;

const squash = (text: string): string => text.replaceAll(PIPE_SPACES, "|");

const doc = squash(readFileSync("DESIGN.md", "utf-8"));

const isTokenKey = (key: string): key is keyof ThemeTokens => key in themes.amber;

const rows = Object.keys(themes.amber)
  .filter((key) => isTokenKey(key))
  .map((key) => {
    const values = themeIds.map((id) => `\`${themes[id][key]}\``).join("|");
    return `|\`${tokenToCssVar(key)}\`|${values}|`;
  });

describe("DESIGN.md", () => {
  test("has a header row for every theme", () => {
    expect(doc).toContain(squash(`| Token | ${themeIds.join(" | ")} |`));
  });

  test.each(rows)("colour table row %s matches themes.ts", (row) => {
    expect(doc).toContain(row);
  });
});

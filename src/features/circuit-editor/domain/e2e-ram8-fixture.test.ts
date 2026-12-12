import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, test } from "vitest";

import { parseProjectFile, serializeProject } from "~/features/projects";

import { runMemoryTest } from "./memory-test";
import { ram8FromNand } from "./ram8-nand.fixtures";

const FIXTURES = path.join(import.meta.dirname, "..", "..", "..", "..", "e2e", "fixtures");
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gu;
const HEX = 16;
const ID_DIGITS = 12;
const ID_BASE = 0x1_00_00;

const withFixedIds = (text: string): string => {
  const ids = new Map<string, string>();
  return text.replaceAll(UUID, (id) => {
    const known = ids.get(id);
    if (known !== undefined) {
      return known;
    }
    const fixed = `00000000-0000-4000-8000-${(ID_BASE + ids.size).toString(HEX).padStart(ID_DIGITS, "0")}`;
    ids.set(id, fixed);
    return fixed;
  });
};

const PROJECT_END = "\n  }\n}\n";

const unlockedLibrary = (): string => {
  const text = readFileSync(path.join(FIXTURES, "library.json"), "utf-8");
  expect(text.endsWith(PROJECT_END)).toBe(true);
  return `${text.slice(0, -PROJECT_END.length)},\n    "memoryUnlocked": true${PROJECT_END}`;
};

const CASES = [
  { file: "ram8-nand.json", build: () => `${withFixedIds(serializeProject(ram8FromNand()))}\n` },
  { file: "library-unlocked.json", build: unlockedLibrary },
] as const;

describe("the memory unlock E2E fixtures", () => {
  test.each(CASES)("$file is what the builders produce, and it imports", ({ file, build }) => {
    const target = path.join(FIXTURES, file);
    const generated = build();
    if (process.env["UPDATE_E2E_FIXTURES"] === "1") {
      writeFileSync(target, generated);
    }
    const committed = readFileSync(target, "utf-8");
    expect(committed, "Run: UPDATE_E2E_FIXTURES=1 pnpm vitest run e2e-ram8-fixture").toBe(
      generated,
    );
    expect(parseProjectFile(committed).ok).toBe(true);
  });

  test("the RAM8 file passes the memory test after it is imported", () => {
    const parsed = parseProjectFile(readFileSync(path.join(FIXTURES, "ram8-nand.json"), "utf-8"));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(runMemoryTest(parsed.value, parsed.value.lastOpenedChipId).ok).toBe(true);
    }
  });
});

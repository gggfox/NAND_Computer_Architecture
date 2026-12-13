import { describe, expect, test } from "vitest";

import { hackIsa } from "~/features/isa";

import { toggleBreakpoint } from "./breakpoints";
import { disassembleRom, MAX_LINES } from "./disassembly";

describe("disassembleRom", () => {
  test("makes one line for each address up to the last word", () => {
    const { lines, truncated } = disassembleRom(hackIsa, [
      { address: 0, value: 2 },
      { address: 2, value: 3 },
    ]);
    expect(lines.map((line) => line.text)).toEqual(["@2", "@0", "@3"]);
    expect(truncated).toBe(false);
  });

  test("marks a word that is not an instruction", () => {
    const [line] = disassembleRom(hackIsa, [{ address: 0, value: 0x1_00_00 }]).lines;
    expect(line?.text).toBeUndefined();
  });

  test("ignores a zero word at the end of the ROM", () => {
    const { lines } = disassembleRom(hackIsa, [
      { address: 0, value: 2 },
      { address: 5, value: 0 },
    ]);
    expect(lines).toHaveLength(1);
  });

  test("shows at most MAX_LINES lines", () => {
    const result = disassembleRom(hackIsa, [{ address: MAX_LINES + 5, value: 1 }]);
    expect(result.lines).toHaveLength(MAX_LINES);
    expect(result.truncated).toBe(true);
  });

  test("shows no line for an empty ROM", () => {
    expect(disassembleRom(hackIsa, []).lines).toEqual([]);
  });
});

describe("toggleBreakpoint", () => {
  test("adds, then removes, an address without changing the old set", () => {
    const empty: readonly number[] = [];
    const one = toggleBreakpoint(empty, 3);
    expect(one).toEqual([3]);
    expect(empty).toEqual([]);
    expect(toggleBreakpoint(one, 3)).toEqual([]);
  });
});

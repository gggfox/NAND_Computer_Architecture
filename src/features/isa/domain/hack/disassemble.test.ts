import { describe, expect, it } from "vitest";

import { hackIsa } from "./hack";
import { bin, words } from "./hack.fixtures";

const NOT_A_WORD = 65_536;
const BAD_PREFIX = 32_768;

describe("hack disassemble", () => {
  it.each([
    [0, "@0"],
    [32_767, "@32767"],
    [bin("1110101010000111"), "0;JMP"],
    [bin("1110110000010000"), "D=A"],
    [bin("1111000010010000"), "D=D+M"],
    [bin("1110001100001000"), "M=D"],
    [bin("1110001100000001"), "D;JGT"],
    [bin("1111010101111000"), "AMD=D|M"],
  ])("renders %i as %s", (word, text) => {
    expect(hackIsa.disassemble(word)).toEqual({ ok: true, value: text });
  });

  it("returns errors for out-of-range and invalid words", () => {
    expect(hackIsa.disassemble(NOT_A_WORD)).toEqual({
      ok: false,
      error: { type: "WordOutOfRange", word: NOT_A_WORD },
    });
    expect(hackIsa.disassemble(-1).ok).toBe(false);
    expect(hackIsa.disassemble(1.5).ok).toBe(false);
    expect(hackIsa.disassemble(BAD_PREFIX)).toEqual({
      ok: false,
      error: { type: "InvalidInstruction", word: BAD_PREFIX },
    });
    expect(hackIsa.disassemble(bin("1110000001000000")).ok).toBe(false);
  });

  it("round trips every valid C-instruction word", () => {
    let valid = 0;
    for (let word = BAD_PREFIX; word < NOT_A_WORD; word += 1) {
      const text = hackIsa.disassemble(word);
      if (text.ok) {
        valid += 1;
        expect(words(text.value)).toEqual([word]);
      }
    }
    expect(valid).toBe(28 * 8 * 8);
  });
});

describe("hack isa description", () => {
  it("describes words, registers and probes", () => {
    expect(hackIsa.wordWidth).toBe(16);
    expect(hackIsa.registers).toEqual([
      { name: "A", width: 16 },
      { name: "D", width: 16 },
    ]);
    expect(hackIsa.probeNames).toEqual(["A", "D", "PC"]);
  });

  it("returns a typed not-implemented error from step", () => {
    expect(hackIsa.step({ registerA: 0, registerD: 0, pc: 0 })).toEqual({
      ok: false,
      error: { type: "NotImplemented" },
    });
  });
});

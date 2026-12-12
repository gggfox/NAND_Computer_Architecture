import { describe, expect, it } from "vitest";

import { assemble, bin, COURSE_COMPS, FORM_CASES, PREDEFINED_CASES, words } from "./hack.fixtures";

describe("hack assemble: instruction forms", () => {
  it.each(FORM_CASES)("assembles %s", (text, expected) => {
    expect(assemble(text)).toEqual({ ok: true, value: [bin(expected)] });
  });

  it("accepts every comp of the course table", () => {
    for (const comp of COURSE_COMPS) {
      expect(assemble(`D=${comp}`).ok).toBe(true);
    }
  });

  it("ignores comments, blank lines, whitespace and CRLF", () => {
    const text = "// header\r\n\r\n   @ 7  // seven\r\n  D = M + 1 ; JEQ \r\n";
    expect(words(text)).toEqual([7, bin("1111110111010010")]);
  });
});

describe("hack assemble: symbols", () => {
  it.each(PREDEFINED_CASES)("resolves predefined symbol in %s", (text, value) => {
    expect(words(text)).toEqual([bin(value)]);
  });

  it("allocates variables from address 16 in order of first use", () => {
    expect(words("@i\n@sum\n@i\n@sum.total")).toEqual([16, 17, 16, 18]);
  });

  it("resolves labels to the next instruction, forward and backward", () => {
    const text = "(TOP)\n@END\n0;JMP\n(MID)\n@TOP\n@MID\n(END)\n@END";
    expect(words(text)).toEqual([4, bin("1110101010000111"), 0, 2, 4]);
  });

  it("accepts symbol characters . $ : and _", () => {
    expect(words("(a.b$c:d_e)\n@a.b$c:d_e")).toEqual([0]);
  });

  it("resolves a label that is defined after its first use", () => {
    expect(words("@x\n(x)\n@x")).toEqual([1, 1]);
  });
});

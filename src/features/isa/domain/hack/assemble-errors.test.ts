import { describe, expect, it } from "vitest";

import { assemble } from "./hack.fixtures";

describe("hack assemble: errors", () => {
  it("rejects a symbol with an illegal character", () => {
    expect(assemble("@ok\n@foo!")).toEqual({
      ok: false,
      error: { type: "InvalidSymbol", line: 2, symbol: "foo!" },
    });
  });

  it("rejects a symbol that starts with a digit", () => {
    expect(assemble("@1abc")).toEqual({
      ok: false,
      error: { type: "InvalidSymbol", line: 1, symbol: "1abc" },
    });
  });

  it("rejects a bad comp", () => {
    expect(assemble("// c\nD=D+2")).toEqual({
      ok: false,
      error: { type: "BadComp", line: 2, comp: "D+2" },
    });
  });

  it("rejects commuted comps that the course does not accept", () => {
    expect(assemble("D=A+D").ok).toBe(false);
  });

  it("rejects a value above 32767", () => {
    expect(assemble("@32768")).toEqual({
      ok: false,
      error: { type: "ValueOutOfRange", line: 1, value: 32_768 },
    });
  });
});

describe("hack assemble: field and label errors", () => {
  it("rejects a bad dest", () => {
    expect(assemble("X=D")).toEqual({
      ok: false,
      error: { type: "BadDest", line: 1, dest: "X" },
    });
    expect(assemble("=D").ok).toBe(false);
  });

  it("rejects a bad jump", () => {
    expect(assemble("D;JXX")).toEqual({
      ok: false,
      error: { type: "BadJump", line: 1, jump: "JXX" },
    });
    expect(assemble("D;").ok).toBe(false);
  });

  it("rejects a duplicate label and a label that reuses a predefined symbol", () => {
    expect(assemble("(A1)\n@1\n\n(A1)")).toEqual({
      ok: false,
      error: { type: "DuplicateLabel", line: 4, label: "A1", firstLine: 1 },
    });
    expect(assemble("(SP)").ok).toBe(false);
  });

  it("rejects malformed labels", () => {
    expect(assemble("(LOOP")).toEqual({
      ok: false,
      error: { type: "InvalidSyntax", line: 1, text: "(LOOP" },
    });
    expect(assemble("(1x)").ok).toBe(false);
  });

  it("rejects a program larger than the ROM", () => {
    const result = assemble("@1\n".repeat(32_769));
    expect(result).toMatchObject({ ok: false, error: { type: "ProgramTooLarge" } });
  });

  it("returns an error value on garbage input", () => {
    expect(assemble("\u0000\n@\n(").ok).toBe(false);
    expect(assemble("@").ok).toBe(false);
  });
});

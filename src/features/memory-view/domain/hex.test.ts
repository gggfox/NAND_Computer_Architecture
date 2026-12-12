import { describe, expect, test } from "vitest";

import { hexDigits, parseHex } from "./hex";

describe("hexDigits", () => {
  test.each([
    [0xa, 8, "0A"],
    [0xbe_ef, 16, "BEEF"],
    [1, 32, "00000001"],
    [0xff_ff_ff_ff, 32, "FFFFFFFF"],
  ])("formats %i as %i bits", (value, bits, expected) => {
    expect(hexDigits(value, bits)).toBe(expected);
  });
});

describe("parseHex", () => {
  test.each([
    ["ff", 255],
    ["0xFF", 255],
    ["  1a  ", 26],
    ["0X10", 16],
  ])("reads %s", (text, value) => {
    expect(parseHex(text)).toEqual({ ok: true, value });
  });

  test.each(["", "0x", "xyz", "12 34", "-1", "1.5"])("rejects %j", (text) => {
    expect(parseHex(text)).toEqual({ ok: false, error: { type: "NotHex", text } });
  });
});

import { assert, integer, property, record, uniqueArray } from "fast-check";
import { describe, expect, test } from "vitest";

import type { MemoryWord } from "~/features/simulation";

import { hexDigits } from "./hex";
import { MAX_HEX_IMAGE_BYTES, parseHexImage } from "./hex-image";

const words = (text: string, width = 16, size = 16) => parseHexImage(text, width, size);

describe("parseHexImage", () => {
  test("reads several words on a line and on many lines", () => {
    expect(words("1 2 3\n00ff\n")).toEqual({
      ok: true,
      value: [
        { address: 0, value: 1 },
        { address: 1, value: 2 },
        { address: 2, value: 3 },
        { address: 3, value: 0xff },
      ],
    });
  });

  test("reads upper and lower case digits and CRLF lines", () => {
    expect(words("aB\r\nCd\r\n")).toEqual({
      ok: true,
      value: [
        { address: 0, value: 0xab },
        { address: 1, value: 0xcd },
      ],
    });
  });

  test("moves to an @ address", () => {
    expect(words("@A 5\n@2 7 8")).toEqual({
      ok: true,
      value: [
        { address: 0xa, value: 5 },
        { address: 2, value: 7 },
        { address: 3, value: 8 },
      ],
    });
  });

  test("ignores comments and blank lines but counts their line numbers", () => {
    expect(words("// header\n\n1 // one\n  \n2")).toEqual({
      ok: true,
      value: [
        { address: 0, value: 1 },
        { address: 1, value: 2 },
      ],
    });
    expect(words("1\n\n// x\nzz")).toEqual({
      ok: false,
      error: { type: "BadToken", line: 4, token: "zz" },
    });
  });
});

describe("parseHexImage values", () => {
  test("keeps no word that is 0", () => {
    expect(words("0 0000 1")).toEqual({ ok: true, value: [{ address: 2, value: 1 }] });
  });

  test("an empty file gives no words", () => {
    expect(words("")).toEqual({ ok: true, value: [] });
  });

  test.each(["0x10", "12g", "-1", "1.5", "@", "@@1", "@xyz"])("rejects the token %j", (token) => {
    expect(words(`1\n${token}`)).toEqual({
      ok: false,
      error: { type: "BadToken", line: 2, token },
    });
  });
});

describe("parseHexImage limits", () => {
  test("rejects a word wider than the part", () => {
    expect(words("1\n10000", 16)).toEqual({
      ok: false,
      error: { type: "WordTooWide", line: 2, token: "10000", wordWidth: 16 },
    });
    expect(words("100", 8)).toMatchObject({ ok: false, error: { type: "WordTooWide" } });
    expect(words("00ff", 8)).toEqual({ ok: true, value: [{ address: 0, value: 0xff }] });
    expect(words("FFFFFFFF", 32, 4)).toEqual({
      ok: true,
      value: [{ address: 0, value: 0xff_ff_ff_ff }],
    });
    expect(words("1FFFFFFFF", 32, 4)).toMatchObject({ ok: false });
  });

  test("rejects a word after the last address", () => {
    expect(words("1 2 3", 16, 2)).toEqual({
      ok: false,
      error: { type: "AddressBeyondRom", line: 1, size: 2 },
    });
  });

  test("rejects an @ address beyond the ROM", () => {
    expect(words("1\n@10 2", 16, 16)).toEqual({
      ok: false,
      error: { type: "AddressBeyondRom", line: 2, size: 16 },
    });
    expect(words("@FFFFFFFFFFFFFFFFFF")).toMatchObject({
      ok: false,
      error: { type: "AddressBeyondRom", line: 1 },
    });
  });
});

describe("parseHexImage size and round trip", () => {
  test("accepts a file at the size limit and rejects one byte more", () => {
    const filler = `//${" ".repeat(MAX_HEX_IMAGE_BYTES - 2)}`;
    expect(parseHexImage(filler, 16, 4)).toEqual({ ok: true, value: [] });
    expect(parseHexImage(`${filler} `, 16, 4)).toEqual({
      ok: false,
      error: {
        type: "FileTooLarge",
        bytes: MAX_HEX_IMAGE_BYTES + 1,
        limit: MAX_HEX_IMAGE_BYTES,
      },
    });
  });

  test("writing words as text and parsing them back gives the same words", async () => {
    const WIDTH = 16;
    const SIZE = 64;
    const word = record({
      address: integer({ min: 0, max: SIZE - 1 }),
      value: integer({ min: 1, max: 2 ** WIDTH - 1 }),
    });
    await assert(
      property(
        uniqueArray(word, { selector: (item) => item.address }),
        (image: readonly MemoryWord[]) => {
          const expected = image.toSorted((first, second) => first.address - second.address);
          const text = expected
            .map((item) => `@${item.address.toString(16)} ${hexDigits(item.value, WIDTH)} // note`)
            .join("\n");
          expect(parseHexImage(text, WIDTH, SIZE)).toEqual({ ok: true, value: expected });
        },
      ),
    );
  });
});

import { err, ok } from "~/shared/result";
import type { Result } from "~/shared/result";

const HEX = 16;
const BITS_PER_DIGIT = 4;

export interface HexError {
  readonly type: "NotHex";
  readonly text: string;
}

export const hexDigits = (value: number, bits: number): string =>
  value
    .toString(HEX)
    .toUpperCase()
    .padStart(Math.ceil(bits / BITS_PER_DIGIT), "0");

const HEX_TEXT = /^(?:0x)?[0-9a-f]+$/iu;

/** Reads hex text with or without a `0x` prefix. The caller checks the range. */
export const parseHex = (text: string): Result<number, HexError> => {
  const trimmed = text.trim();
  return HEX_TEXT.test(trimmed)
    ? ok(Number.parseInt(trimmed.replace(/^0x/iu, ""), HEX))
    : err({ type: "NotHex", text });
};

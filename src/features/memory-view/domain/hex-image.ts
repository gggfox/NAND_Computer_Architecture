import type { MemoryWord } from "~/features/simulation";
import { err, ok } from "~/shared/result";
import type { Result } from "~/shared/result";
import { z } from "~/shared/zod";

const HEX = 16;
const BASE_TWO = 2;
const BITS_PER_DIGIT = 4;
const KILOBYTE = 1024;
export const MAX_HEX_IMAGE_BYTES = KILOBYTE * KILOBYTE;

export type HexImageError =
  | { readonly type: "FileTooLarge"; readonly bytes: number; readonly limit: number }
  | { readonly type: "BadToken"; readonly line: number; readonly token: string }
  | {
      readonly type: "WordTooWide";
      readonly line: number;
      readonly token: string;
      readonly wordWidth: number;
    }
  | {
      readonly type: "AddressBeyondRom";
      readonly line: number;
      readonly size: number;
    };

const wordToken = z.string().regex(/^[0-9a-f]+$/iu);
const addressToken = z.string().regex(/^@[0-9a-f]+$/iu);

interface Token {
  readonly line: number;
  readonly text: string;
}

interface Layout {
  readonly wordWidth: number;
  readonly size: number;
}

interface Cursor {
  readonly address: number;
  readonly words: readonly MemoryWord[];
}

const tokensOf = (text: string): readonly Token[] =>
  text.split(/\r\n|\r|\n/u).flatMap((line, index) =>
    (line.split("//", 1)[0] ?? "")
      .split(/\s+/u)
      .filter((word) => word !== "")
      .map((word) => ({ line: index + 1, text: word })),
  );

const valueOf = (digits: string, maxDigits: number): number | undefined => {
  const significant = digits.replace(/^0+/u, "");
  return significant.length > maxDigits ? undefined : Number.parseInt(significant || "0", HEX);
};

const maxDigitsOf = (wordWidth: number): number => Math.ceil(wordWidth / BITS_PER_DIGIT);

const jump = (token: Token, layout: Layout, cursor: Cursor): Result<Cursor, HexImageError> => {
  const address = valueOf(token.text.slice(1), maxDigitsOf(layout.wordWidth));
  return address === undefined || address >= layout.size
    ? err({ type: "AddressBeyondRom", line: token.line, size: layout.size })
    : ok({ ...cursor, address });
};

const place = (token: Token, layout: Layout, cursor: Cursor): Result<Cursor, HexImageError> => {
  const value = valueOf(token.text, maxDigitsOf(layout.wordWidth));
  if (value === undefined || value >= BASE_TWO ** layout.wordWidth) {
    return err({
      type: "WordTooWide",
      line: token.line,
      token: token.text,
      wordWidth: layout.wordWidth,
    });
  }
  if (cursor.address >= layout.size) {
    return err({ type: "AddressBeyondRom", line: token.line, size: layout.size });
  }
  const words = value === 0 ? cursor.words : [...cursor.words, { address: cursor.address, value }];
  return ok({ address: cursor.address + 1, words });
};

const advance = (token: Token, layout: Layout, cursor: Cursor): Result<Cursor, HexImageError> => {
  if (addressToken.safeParse(token.text).success) {
    return jump(token, layout, cursor);
  }
  return wordToken.safeParse(token.text).success
    ? place(token, layout, cursor)
    : err({ type: "BadToken", line: token.line, token: token.text });
};

export const parseHexImage = (
  text: string,
  wordWidth: number,
  size: number,
): Result<readonly MemoryWord[], HexImageError> => {
  const bytes = new TextEncoder().encode(text).length;
  if (bytes > MAX_HEX_IMAGE_BYTES) {
    return err({ type: "FileTooLarge", bytes, limit: MAX_HEX_IMAGE_BYTES });
  }
  let cursor: Cursor = { address: 0, words: [] };
  for (const token of tokensOf(text)) {
    const next = advance(token, { wordWidth, size }, cursor);
    if (!next.ok) {
      return next;
    }
    cursor = next.value;
  }
  return ok(cursor.words);
};

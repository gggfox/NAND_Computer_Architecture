import { err, ok } from "~/shared/result";
import type { Result } from "~/shared/result";

const BYTE = 8;
const HALF_WORD = 16;
const LONG_WORD = 32;

export const WORD_WIDTHS = [BYTE, HALF_WORD, LONG_WORD] as const;
export type WordWidth = (typeof WORD_WIDTHS)[number];

export const DEFAULT_WORD_WIDTH: WordWidth = HALF_WORD;

const KILO = 1024;
const RAM_KILOWORDS = 16;
const ROM_KILOWORDS = 32;
export const MAX_RAM_WORDS = RAM_KILOWORDS * KILO;
export const MAX_ROM_WORDS = ROM_KILOWORDS * KILO;

export type MemoryKind = "ram" | "rom";

export interface MemorySpec {
  readonly kind: MemoryKind;
  readonly wordWidth: WordWidth;
  readonly size: number;
}

export interface MemoryWord {
  readonly address: number;
  readonly value: number;
}

export type MemoryError =
  | { readonly type: "InvalidWordWidth"; readonly wordWidth: number }
  | {
      readonly type: "InvalidSize";
      readonly kind: MemoryKind;
      readonly size: number;
      readonly max: number;
    }
  | { readonly type: "AddressOutOfRange"; readonly address: number; readonly size: number }
  | { readonly type: "ValueOutOfRange"; readonly value: number; readonly wordWidth: WordWidth };

/** The pins a RAM clock edge looks at. A ROM has none of these pins and ignores them. */
export interface MemoryPins {
  readonly address: number;
  readonly dataIn: number;
  readonly write: boolean;
  readonly clock: boolean;
}

export interface Memory {
  readonly spec: MemorySpec;
  /** The word at `address`, or 0 outside the memory. Marks the address as the last read. */
  readonly read: (address: number) => number;
  /** The word at `address` without marking a read; for views. */
  readonly peek: (address: number) => number;
  /** Writes on a rising clock edge when `write` is set. Does nothing for a ROM. */
  readonly clock: (pins: MemoryPins) => void;
  /** Sets one word directly, for the memory view and preset images. */
  readonly poke: (address: number, value: number) => Result<MemoryWord, MemoryError>;
  readonly lastRead: () => number | undefined;
  readonly lastWrite: () => number | undefined;
  /** Every word that is not 0, by address; the only words a saved project needs. */
  readonly changedWords: () => readonly MemoryWord[];
}

const maxWords = (kind: MemoryKind): number => (kind === "ram" ? MAX_RAM_WORDS : MAX_ROM_WORDS);

export const validateMemorySpec = (
  kind: MemoryKind,
  wordWidth: number,
  size: number,
): Result<MemorySpec, MemoryError> => {
  const width = WORD_WIDTHS.find((allowed) => allowed === wordWidth);
  if (width === undefined) {
    return err({ type: "InvalidWordWidth", wordWidth });
  }
  const max = maxWords(kind);
  if (!Number.isInteger(size) || size < 1 || size > max) {
    return err({ type: "InvalidSize", kind, size, max });
  }
  return ok({ kind, wordWidth: width, size });
};

const BINARY = 2;

const largestWord = (wordWidth: WordWidth): number => BINARY ** wordWidth - 1;

const isWord = (value: number, wordWidth: WordWidth): boolean =>
  Number.isInteger(value) && value >= 0 && value <= largestWord(wordWidth);

const isAddress = (address: number, size: number): boolean =>
  Number.isInteger(address) && address >= 0 && address < size;

const buildMemory = ({ kind, wordWidth, size }: MemorySpec): Memory => {
  const words = new Map<number, number>();
  const last: { read?: number; write?: number } = {};
  let clockWasHigh = false;
  const peek = (address: number): number =>
    isAddress(address, size) ? (words.get(address) ?? 0) : 0;
  const store = (address: number, value: number): void => {
    if (value === 0) {
      words.delete(address);
    } else {
      words.set(address, value);
    }
  };
  return {
    spec: { kind, wordWidth, size },
    peek,
    read: (address) => {
      if (isAddress(address, size)) {
        last.read = address;
      }
      return peek(address);
    },
    clock: (pins) => {
      const risingEdge = pins.clock && !clockWasHigh;
      clockWasHigh = pins.clock;
      if (kind === "ram" && risingEdge && pins.write && isAddress(pins.address, size)) {
        store(pins.address, (pins.dataIn & largestWord(wordWidth)) >>> 0);
        last.write = pins.address;
      }
    },
    poke: (address, value) => {
      if (!isAddress(address, size)) {
        return err({ type: "AddressOutOfRange", address, size });
      }
      if (!isWord(value, wordWidth)) {
        return err({ type: "ValueOutOfRange", value, wordWidth });
      }
      store(address, value);
      return ok({ address, value });
    },
    lastRead: () => last.read,
    lastWrite: () => last.write,
    changedWords: () =>
      [...words.keys()]
        .toSorted((first, second) => first - second)
        .map((address) => ({ address, value: words.get(address) ?? 0 })),
  };
};

/** A new memory with the same spec and the same words; the last read and write are not copied. */
export const cloneMemory = (memory: Memory): Memory => {
  const copy = buildMemory(memory.spec);
  for (const { address, value } of memory.changedWords()) {
    copy.poke(address, value);
  }
  return copy;
};

/**
 * A word memory with no ISA knowledge (ADR 23, ADR 58). It keeps only the words that are not 0,
 * so a 16K RAM costs nothing until written. `preset` loads a ROM image or a saved RAM.
 */
export const createMemory = (
  spec: MemorySpec,
  preset: readonly MemoryWord[] = [],
): Result<Memory, MemoryError> => {
  const checked = validateMemorySpec(spec.kind, spec.wordWidth, spec.size);
  if (!checked.ok) {
    return checked;
  }
  const memory = buildMemory(checked.value);
  for (const { address, value } of preset) {
    const loaded = memory.poke(address, value);
    if (!loaded.ok) {
      return loaded;
    }
  }
  return ok(memory);
};

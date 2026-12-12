import type { MemoryKind, MemoryWord, WordWidth } from "./memory";
import type { NetlistSource, SignalRef } from "./netlist";

const BASE = 2;

const bitsOf = (first: number, count: number): readonly SignalRef[] =>
  Array.from({ length: count }, (_unused, bit) => ({ kind: "input", index: first + bit }));

interface MemoryFixture {
  readonly kind: MemoryKind;
  readonly wordWidth: WordWidth;
  readonly size: number;
  readonly addressBits: number;
  readonly words?: readonly MemoryWord[];
  readonly extraNands?: NetlistSource["nands"];
}

/**
 * One memory block. Inputs are the address bits, then the data in bits, then write (a RAM only).
 * The clock is the engine clock. The outputs are the data out bits, bit 0 first.
 */
export const memorySource = (fixture: MemoryFixture): NetlistSource => {
  const { kind, wordWidth, size, addressBits, words = [], extraNands = [] } = fixture;
  const ram = kind === "ram";
  return {
    inputCount: addressBits + (ram ? wordWidth + 1 : 0),
    nands: extraNands,
    outputs: Array.from({ length: wordWidth }, (_unused, bit) => ({
      kind: "memory",
      block: 0,
      bit,
    })),
    memories: [
      {
        spec: { kind, wordWidth, size },
        words,
        address: bitsOf(0, addressBits),
        dataIn: ram ? bitsOf(addressBits, wordWidth) : [],
        write: ram ? bitsOf(addressBits + wordWidth, 1)[0] : undefined,
        clock: ram ? { kind: "clock" } : undefined,
      },
    ],
  };
};

export const bitInputs = (
  first: number,
  count: number,
  value: number,
): readonly { readonly index: number; readonly value: 0 | 1 }[] =>
  Array.from({ length: count }, (_unused, bit) => ({
    index: first + bit,
    value: Math.floor(value / BASE ** bit) % BASE === 1 ? 1 : 0,
  }));

export const wordOf = (outputs: readonly (0 | 1)[]): number =>
  outputs.reduce<number>((sum, bit, index) => sum + bit * BASE ** index, 0);

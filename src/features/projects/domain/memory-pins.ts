import type { BitWidth, InstanceKind } from "./model";

export type MemoryPartKind = Extract<InstanceKind, { readonly type: "ram" | "rom" }>;

export interface MemoryPin {
  readonly number: number;
  readonly name: string;
  readonly role: "source" | "sink";
  readonly width: BitWidth;
}

const NIBBLE = 4;
const BYTE = 8;
const HALF_WORD = 16;
const BINARY = 2;
const ADDRESS_WIDTHS: readonly BitWidth[] = [1, NIBBLE, BYTE, HALF_WORD];

/** The narrowest bus that can name every word. An address past the size reads 0 and writes nothing. */
export const memoryAddressWidth = (size: number): BitWidth =>
  ADDRESS_WIDTHS.find((width) => BINARY ** width >= size) ?? HALF_WORD;

export const MEMORY_PIN = { address: 0, dataIn: 1, write: 2, clock: 3, dataOut: 4 } as const;
const ROM_DATA_OUT = 1;

/** A RAM has address, data in, write, clock and data out; a ROM has address and data out. */
export const memoryPins = (kind: MemoryPartKind): readonly MemoryPin[] => {
  const address: MemoryPin = {
    number: MEMORY_PIN.address,
    name: "addr",
    role: "sink",
    width: memoryAddressWidth(kind.size),
  };
  if (kind.type === "rom") {
    return [address, { number: ROM_DATA_OUT, name: "out", role: "source", width: kind.wordWidth }];
  }
  return [
    address,
    { number: MEMORY_PIN.dataIn, name: "in", role: "sink", width: kind.wordWidth },
    { number: MEMORY_PIN.write, name: "write", role: "sink", width: 1 },
    { number: MEMORY_PIN.clock, name: "clock", role: "sink", width: 1 },
    { number: MEMORY_PIN.dataOut, name: "out", role: "source", width: kind.wordWidth },
  ];
};

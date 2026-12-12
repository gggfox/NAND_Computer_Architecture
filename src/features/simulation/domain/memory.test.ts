import { assert, describe, expect, test } from "vitest";

import {
  cloneMemory,
  createMemory,
  MAX_RAM_WORDS,
  MAX_ROM_WORDS,
  validateMemorySpec,
  WORD_WIDTHS,
} from "./memory";
import type { Memory, MemorySpec, MemoryWord, WordWidth } from "./memory";

const must = (spec: MemorySpec, preset?: readonly MemoryWord[]): Memory => {
  const memory = createMemory(spec, preset);
  assert(memory.ok, "the memory spec is valid");
  return memory.value;
};

const ramOf = (wordWidth: WordWidth, size: number): Memory =>
  must({ kind: "ram", wordWidth, size });

const romOf = (size: number, preset: readonly MemoryWord[]): Memory =>
  must({ kind: "rom", wordWidth: 16, size }, preset);

const pulse = (memory: Memory, word: MemoryWord, write = true): void => {
  const pins = { address: word.address, dataIn: word.value, write };
  memory.clock({ ...pins, clock: false });
  memory.clock({ ...pins, clock: true });
};

describe("validateMemorySpec", () => {
  test.each(WORD_WIDTHS)("accepts word width %i", (width) => {
    expect(validateMemorySpec("ram", width, 8).ok).toBe(true);
  });

  test.each([0, 1, 12, 64])("rejects word width %i", (width) => {
    expect(validateMemorySpec("ram", width, 8)).toEqual({
      ok: false,
      error: { type: "InvalidWordWidth", wordWidth: width },
    });
  });

  test("a RAM holds up to 16K words and a ROM up to 32K", () => {
    expect(validateMemorySpec("ram", 16, MAX_RAM_WORDS).ok).toBe(true);
    expect(validateMemorySpec("rom", 16, MAX_ROM_WORDS).ok).toBe(true);
    expect(validateMemorySpec("ram", 16, MAX_RAM_WORDS + 1)).toEqual({
      ok: false,
      error: { type: "InvalidSize", kind: "ram", size: MAX_RAM_WORDS + 1, max: MAX_RAM_WORDS },
    });
    expect(validateMemorySpec("rom", 16, MAX_ROM_WORDS + 1).ok).toBe(false);
  });

  test.each([0, -1, 1.5, Number.NaN])("rejects size %s", (size) => {
    expect(validateMemorySpec("rom", 16, size).ok).toBe(false);
  });
});

describe("createMemory", () => {
  test("re-checks the spec it is given", () => {
    const spec: MemorySpec = { kind: "ram", wordWidth: 16, size: MAX_RAM_WORDS + 1 };
    expect(createMemory(spec).ok).toBe(false);
  });

  test("a preset word that does not fit is an error", () => {
    const spec: MemorySpec = { kind: "rom", wordWidth: 8, size: 4 };
    expect(createMemory(spec, [{ address: 4, value: 1 }])).toEqual({
      ok: false,
      error: { type: "AddressOutOfRange", address: 4, size: 4 },
    });
    expect(createMemory(spec, [{ address: 0, value: 256 }])).toEqual({
      ok: false,
      error: { type: "ValueOutOfRange", value: 256, wordWidth: 8 },
    });
  });
});

describe("RAM clock edge", () => {
  test("writes a word on the rising clock edge and reads it back", () => {
    const ram = ramOf(16, 64);
    pulse(ram, { address: 5, value: 0xbe_ef });
    expect(ram.read(5)).toBe(0xbe_ef);
    expect(ram.read(6)).toBe(0);
  });

  test("does not write while the clock is high or falls, or when write is low", () => {
    const ram = ramOf(16, 64);
    ram.clock({ address: 1, dataIn: 7, write: true, clock: true });
    ram.clock({ address: 2, dataIn: 9, write: true, clock: true });
    ram.clock({ address: 3, dataIn: 9, write: true, clock: false });
    pulse(ram, { address: 4, value: 9 }, false);
    expect(ram.changedWords()).toEqual([{ address: 1, value: 7 }]);
  });

  test("ignores a write outside the memory", () => {
    const ram = ramOf(16, 4);
    pulse(ram, { address: 4, value: 1 });
    pulse(ram, { address: -1, value: 1 });
    expect(ram.changedWords()).toEqual([]);
    expect(ram.lastWrite()).toBeUndefined();
  });
});

describe("RAM word width and storage", () => {
  test("keeps only the bits of the word width", () => {
    const ram = ramOf(8, 4);
    pulse(ram, { address: 0, value: 0x1_ff });
    expect(ram.peek(0)).toBe(0xff);
  });

  test("holds an unsigned 32-bit word", () => {
    const ram = ramOf(32, 4);
    pulse(ram, { address: 3, value: 0xff_ff_ff_ff });
    expect(ram.peek(3)).toBe(0xff_ff_ff_ff);
  });

  test("keeps only changed words, sorted, and drops a word set back to 0", () => {
    const ram = ramOf(16, MAX_RAM_WORDS);
    pulse(ram, { address: 900, value: 2 });
    pulse(ram, { address: 3, value: 1 });
    pulse(ram, { address: 900, value: 0 });
    pulse(ram, { address: 8, value: 4 });
    expect(ram.changedWords()).toEqual([
      { address: 3, value: 1 },
      { address: 8, value: 4 },
    ]);
  });
});

describe("RAM tracking and poke", () => {
  test("tracks the last read and the last write", () => {
    const ram = ramOf(16, 16);
    expect(ram.lastRead()).toBeUndefined();
    pulse(ram, { address: 2, value: 5 });
    ram.read(9);
    ram.peek(1);
    ram.read(99);
    expect(ram.lastWrite()).toBe(2);
    expect(ram.lastRead()).toBe(9);
  });

  test("poke checks address and value and does not mark a write", () => {
    const ram = ramOf(8, 4);
    expect(ram.poke(1, 255)).toEqual({ ok: true, value: { address: 1, value: 255 } });
    expect(ram.poke(4, 1)).toEqual({
      ok: false,
      error: { type: "AddressOutOfRange", address: 4, size: 4 },
    });
    expect(ram.poke(0, -1).ok).toBe(false);
    expect(ram.poke(0, 1.5).ok).toBe(false);
    expect(ram.peek(1)).toBe(255);
    expect(ram.lastWrite()).toBeUndefined();
  });
});

describe("ROM", () => {
  const image = [
    { address: 0, value: 0x12_34 },
    { address: 3, value: 0xab_cd },
  ];

  test("returns the preset words at the right addresses", () => {
    const rom = romOf(32, image);
    expect(rom.read(0)).toBe(0x12_34);
    expect(rom.read(1)).toBe(0);
    expect(rom.read(3)).toBe(0xab_cd);
    expect(rom.changedWords()).toEqual(image);
  });

  test("ignores clock pulses", () => {
    const rom = romOf(32, image);
    pulse(rom, { address: 0, value: 7 });
    expect(rom.peek(0)).toBe(0x12_34);
    expect(rom.lastWrite()).toBeUndefined();
  });

  test("reads 0 outside the memory", () => {
    const rom = romOf(4, image);
    expect(rom.read(4)).toBe(0);
    expect(rom.read(0.5)).toBe(0);
    expect(rom.lastRead()).toBeUndefined();
  });
});

describe("cloneMemory", () => {
  test("copies the spec and the words, and then runs apart", () => {
    const original = must({ kind: "ram", wordWidth: 16, size: 8 }, [{ address: 2, value: 9 }]);
    const copy = cloneMemory(original);
    copy.poke(3, 4);
    expect(copy.spec).toEqual(original.spec);
    expect(copy.changedWords()).toEqual([
      { address: 2, value: 9 },
      { address: 3, value: 4 },
    ]);
    expect(original.changedWords()).toEqual([{ address: 2, value: 9 }]);
  });

  test("does not copy the last read or write", () => {
    const original = must({ kind: "ram", wordWidth: 8, size: 4 });
    original.read(1);
    expect(cloneMemory(original).lastRead()).toBeUndefined();
  });
});

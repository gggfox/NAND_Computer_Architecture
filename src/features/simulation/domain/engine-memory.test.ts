import { describe, expect, test } from "vitest";

import { createEngine } from "./engine";
import type { Engine } from "./engine";
import { bitInputs, memorySource, wordOf } from "./memory.fixtures";
import { compileNetlist } from "./netlist";
import type { Netlist, NetlistSource } from "./netlist";

const SEED = 5;
const SETTLE = 50;
const BYTE = 8;
const ADDRESS = { first: 0, count: 2 };
const DATA = { first: 2, count: BYTE };
const WRITE_INPUT = 10;

const compile = (source: NetlistSource): Netlist => {
  const compiled = compileNetlist(source);
  if (!compiled.ok) {
    expect.unreachable("fixture netlist must compile");
  }
  return compiled.value;
};

const start = (source: NetlistSource): Engine => createEngine(compile(source), SEED);

interface Field {
  readonly first: number;
  readonly count: number;
}

const drive = (engine: Engine, field: Field, value: number): void => {
  for (const bit of bitInputs(field.first, field.count, value)) {
    engine.setInput(bit.index, bit.value);
  }
};

const readWord = (engine: Engine, width: number): number =>
  wordOf(Array.from({ length: width }, (_unused, bit) => engine.readOutput(bit)));

const settle = (engine: Engine): void => {
  engine.runUntilStable(SETTLE);
};

const writeWord = (engine: Engine, address: number, value: number): void => {
  drive(engine, ADDRESS, address);
  drive(engine, DATA, value);
  engine.setInput(WRITE_INPUT, 1);
  settle(engine);
  engine.setClock(1);
  settle(engine);
  engine.setClock(0);
  engine.setInput(WRITE_INPUT, 0);
  settle(engine);
};

const readAt = (engine: Engine, address: number): number => {
  drive(engine, ADDRESS, address);
  settle(engine);
  return readWord(engine, BYTE);
};

const ramSource = memorySource({ kind: "ram", wordWidth: BYTE, size: 4, addressBits: 2 });
const ram = (): Engine => start(ramSource);

describe("a RAM in the engine", () => {
  test("writes a word on the clock edge and reads it back", () => {
    const engine = ram();
    writeWord(engine, 2, 0xa5);
    expect(readAt(engine, 2)).toBe(0xa5);
    expect(readAt(engine, 1)).toBe(0);
    expect(engine.memoryWords(0)).toEqual([{ address: 2, value: 0xa5 }]);
  });
});

describe("RAM write rules", () => {
  test("writes nothing while write is low", () => {
    const engine = ram();
    drive(engine, ADDRESS, 1);
    drive(engine, DATA, 0xff);
    engine.setClock(1);
    settle(engine);
    engine.setClock(0);
    settle(engine);
    expect(engine.memoryWords(0)).toEqual([]);
  });

  test("writes once for each rising edge, not while the clock stays high", () => {
    const engine = ram();
    drive(engine, ADDRESS, 3);
    drive(engine, DATA, 0x11);
    engine.setInput(WRITE_INPUT, 1);
    engine.setClock(1);
    settle(engine);
    drive(engine, DATA, 0x22);
    settle(engine);
    expect(engine.memoryWords(0)).toEqual([{ address: 3, value: 0x11 }]);
  });

  test("keeps the words that were written earlier, and drops a word set back to 0", () => {
    const engine = ram();
    writeWord(engine, 0, 7);
    writeWord(engine, 3, 9);
    writeWord(engine, 0, 0);
    expect(engine.memoryWords(0)).toEqual([{ address: 3, value: 9 }]);
  });

  test("an unknown block has no words", () => {
    expect(ram().memoryWords(4)).toEqual([]);
  });

  test("two engines from one netlist do not share words", () => {
    const netlist = compile(ramSource);
    const first = createEngine(netlist, SEED);
    const second = createEngine(netlist, SEED);
    writeWord(first, 1, 3);
    expect(second.memoryWords(0)).toEqual([]);
  });
});

const ROM_WORDS = [
  { address: 1, value: 0xbe_ef },
  { address: 5, value: 0x01_02 },
];

interface RomShape {
  readonly wordWidth: 8 | 16 | 32;
  readonly size: number;
  readonly addressBits: number;
  readonly words?: readonly { readonly address: number; readonly value: number }[];
}

const romOf = ({ words = ROM_WORDS, ...shape }: RomShape): Engine =>
  start(memorySource({ kind: "rom", words, ...shape }));

describe("a ROM in the engine", () => {
  test("reads the preset words and 0 elsewhere", () => {
    const engine = romOf({ wordWidth: 16, size: 8, addressBits: 3 });
    const address = { first: 0, count: 3 };
    const read = (value: number): number => {
      drive(engine, address, value);
      settle(engine);
      return readWord(engine, 16);
    };
    expect([read(1), read(5), read(0), read(7)]).toEqual([0xbe_ef, 0x01_02, 0, 0]);
  });

  test("an address past the size reads 0", () => {
    const engine = romOf({
      wordWidth: 8,
      size: 5,
      addressBits: 3,
      words: [{ address: 4, value: 9 }],
    });
    drive(engine, { first: 0, count: 3 }, 6);
    settle(engine);
    expect(readWord(engine, BYTE)).toBe(0);
  });

  test("a 32-bit word reads back whole", () => {
    const engine = romOf({
      wordWidth: 32,
      size: 2,
      addressBits: 1,
      words: [{ address: 1, value: 0xde_ad_be_ef }],
    });
    engine.setInput(0, 1);
    settle(engine);
    expect(readWord(engine, 32)).toBe(0xde_ad_be_ef);
  });
});

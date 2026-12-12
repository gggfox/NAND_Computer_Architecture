import { describe, expect, test } from "vitest";

import { compileNetlist } from "./netlist";
import type { MemorySource, NetlistSource } from "./netlist";

const singleNand = (a: NetlistSource["outputs"][number]): NetlistSource => ({
  inputCount: 2,
  nands: [{ a, b: { kind: "input", index: 1 } }],
  outputs: [{ kind: "nand", index: 0 }],
});

describe("compileNetlist", () => {
  test("lays signals out as [inputs..., clock, nand outputs...]", () => {
    const result = compileNetlist(singleNand({ kind: "input", index: 0 }));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.inputCount).toBe(2);
      expect(result.value.nandCount).toBe(1);
      expect([...result.value.nandA]).toEqual([0]);
      expect([...result.value.nandB]).toEqual([1]);
      expect([...result.value.outputs]).toEqual([3]);
    }
  });
  test("a nand ref past the last nand is SignalOutOfRange", () => {
    const ref = { kind: "nand", index: 5 } as const;
    expect(compileNetlist(singleNand(ref))).toEqual({
      ok: false,
      error: { type: "SignalOutOfRange", ref },
    });
  });
  test.each([
    { kind: "input", index: 2 },
    { kind: "input", index: -1 },
    { kind: "input", index: 0.5 },
  ] as const)("input ref %o is SignalOutOfRange", (ref) => {
    expect(compileNetlist(singleNand(ref))).toEqual({
      ok: false,
      error: { type: "SignalOutOfRange", ref },
    });
  });
  test("an out-of-range b input is SignalOutOfRange", () => {
    const ref = { kind: "nand", index: 3 } as const;
    const source: NetlistSource = {
      inputCount: 1,
      nands: [{ a: { kind: "input", index: 0 }, b: ref }],
      outputs: [],
    };
    expect(compileNetlist(source)).toEqual({
      ok: false,
      error: { type: "SignalOutOfRange", ref },
    });
  });
  test("an out-of-range output is SignalOutOfRange", () => {
    const ref = { kind: "nand", index: 1 } as const;
    const source: NetlistSource = { ...singleNand({ kind: "input", index: 0 }), outputs: [ref] };
    expect(compileNetlist(source)).toEqual({
      ok: false,
      error: { type: "SignalOutOfRange", ref },
    });
  });
});

describe("compileNetlist clock", () => {
  test("the clock is the signal right after the inputs", () => {
    const result = compileNetlist({
      inputCount: 2,
      nands: [{ a: { kind: "clock" }, b: { kind: "nand", index: 0 } }],
      outputs: [{ kind: "nand", index: 0 }],
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect([...result.value.nandA]).toEqual([2]);
      expect([...result.value.nandB]).toEqual([3]);
      expect([...result.value.outputs]).toEqual([3]);
    }
  });

  test.each([-1, 0.5, Number.NaN, Number.POSITIVE_INFINITY])(
    "inputCount %s is InvalidInputCount",
    (inputCount) => {
      expect(compileNetlist({ inputCount, nands: [], outputs: [] })).toEqual({
        ok: false,
        error: { type: "InvalidInputCount", inputCount },
      });
    },
  );
});

const input = (index: number) => ({ kind: "input", index }) as const;

const rom = (overrides: Partial<MemorySource> = {}): NetlistSource => ({
  inputCount: 2,
  nands: [],
  outputs: [{ kind: "memory", block: 0, bit: 1 }],
  memories: [
    {
      spec: { kind: "rom", wordWidth: 8, size: 4 },
      words: [{ address: 1, value: 3 }],
      address: [input(0), input(1)],
      dataIn: [],
      ...overrides,
    },
  ],
});

const withBlocks = (blocks: readonly MemorySource[]): NetlistSource => ({
  ...rom(),
  memories: blocks,
});

const firstBlock = (): MemorySource => {
  const [block] = rom().memories ?? [];
  return (
    block ?? { spec: { kind: "rom", wordWidth: 8, size: 4 }, words: [], address: [], dataIn: [] }
  );
};

describe("compileNetlist memory layout", () => {
  test("puts the data out bits after the NAND outputs", () => {
    const result = compileNetlist({
      ...rom(),
      nands: [{ a: input(0), b: input(1) }],
      outputs: [{ kind: "memory", block: 0, bit: 7 }],
    });
    expect(result.ok && result.value.memoryBitCount).toBe(8);
    expect(result.ok && [...result.value.outputs]).toEqual([2 + 1 + 1 + 7]);
    expect(result.ok && result.value.memories[0]?.out).toBe(4);
    expect(result.ok && result.value.memories[0]?.clock).toBe(-1);
  });

  test("a second block starts after the first block's bits", () => {
    const first = firstBlock();
    const wide = { ...first, spec: { ...first.spec, wordWidth: 16 as const } };
    const result = compileNetlist({
      ...withBlocks([first, wide]),
      outputs: [{ kind: "memory", block: 1, bit: 15 }],
    });
    expect(result.ok && result.value.memories[1]?.out).toBe(3 + 8);
    expect(result.ok && [...result.value.outputs]).toEqual([3 + 8 + 15]);
  });
});

describe("compileNetlist memory errors", () => {
  test.each([
    { kind: "memory", block: 1, bit: 0 },
    { kind: "memory", block: 0, bit: 8 },
    { kind: "memory", block: 0, bit: -1 },
  ] as const)("memory ref %o is SignalOutOfRange", (ref) => {
    expect(compileNetlist({ ...rom(), outputs: [ref] })).toEqual({
      ok: false,
      error: { type: "SignalOutOfRange", ref },
    });
  });

  test("an address signal that does not exist is SignalOutOfRange", () => {
    const ref = input(5);
    expect(compileNetlist(rom({ address: [ref] }))).toEqual({
      ok: false,
      error: { type: "SignalOutOfRange", ref },
    });
  });

  test("a data in signal that does not exist is SignalOutOfRange", () => {
    const ref = input(5);
    const dataIn = [input(0), input(0), input(0), ref, input(0), input(0), input(0), input(0)];
    const spec = { kind: "ram", wordWidth: 8, size: 4 } as const;
    const result = compileNetlist(rom({ spec, dataIn, write: input(0), clock: { kind: "clock" } }));
    expect(result).toEqual({ ok: false, error: { type: "SignalOutOfRange", ref } });
  });

  test.each([
    ["a size of 0", { spec: { kind: "rom", wordWidth: 8, size: 0 } }],
    ["a word past the size", { words: [{ address: 4, value: 1 }] }],
    ["a word past the width", { words: [{ address: 0, value: 256 }] }],
    ["a RAM with no write and clock", { spec: { kind: "ram", wordWidth: 8, size: 4 } }],
  ] as const)("%s is InvalidMemory", (_name, overrides) => {
    expect(compileNetlist(rom(overrides))).toEqual({
      ok: false,
      error: { type: "InvalidMemory", block: 0 },
    });
  });
});

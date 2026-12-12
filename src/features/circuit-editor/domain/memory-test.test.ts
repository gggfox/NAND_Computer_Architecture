import { describe, expect, it } from "vitest";

import { MEMORY_PIN, piece, wire } from "~/features/projects";
import type { BitWidth } from "~/features/projects";

import { memoryTestValue, runMemoryTest } from "./memory-test";
import { end, io, nandPart, single } from "./to-netlist-source.fixtures";

const WORD = 16;
const NIBBLE = 4;
const BYTE = 8;
const NAND_OUT = 2;
const RAM8 = 8;
const RAM64 = 64;
const SMALL = 4;

interface Build {
  readonly addressBits?: BitWidth;
  readonly size?: number;
  readonly alwaysWrite?: boolean;
  readonly names?: readonly [string, string, string];
}

const NAMES = ["in", "load", "address"] as const;

const chipWith = ({
  addressBits = NIBBLE,
  size = RAM8,
  alwaysWrite = false,
  names = NAMES,
}: Build) => {
  const [dataName, loadName, addressName] = names;
  const pins = io([[addressName, addressBits], [dataName, WORD], loadName], [["out", WORD]]);
  const ram = piece({ type: "ram", wordWidth: WORD, size, words: [] });
  const clock = piece({ type: "clock" });
  const [notLoad, always] = [nandPart(), nandPart()];
  const loadPiece = pins.piece(loadName);
  const gate = [
    wire(end(loadPiece), end(notLoad, 0)),
    wire(end(loadPiece), end(notLoad, 1)),
    wire(end(loadPiece), end(always, 0)),
    wire(end(notLoad, NAND_OUT), end(always, 1)),
  ];
  const writeFrom = alwaysWrite ? end(always, NAND_OUT) : end(loadPiece);
  const wires = [
    wire(end(pins.piece(addressName)), end(ram, MEMORY_PIN.address), addressBits),
    wire(end(pins.piece(dataName)), end(ram, MEMORY_PIN.dataIn), WORD),
    wire(writeFrom, end(ram, MEMORY_PIN.write)),
    wire(end(clock), end(ram, MEMORY_PIN.clock)),
    wire(end(ram, MEMORY_PIN.dataOut), end(pins.piece("out")), WORD),
    ...(alwaysWrite ? gate : []),
  ];
  return single({ pins, parts: alwaysWrite ? [ram, clock, notLoad, always] : [ram, clock], wires });
};

const run = (build: Build) => {
  const { host, project } = chipWith(build);
  return runMemoryTest(project, host.id);
};

describe("runMemoryTest passes", () => {
  it("a correct RAM8 passes", () => {
    expect(run({})).toEqual({ ok: true, value: { words: RAM8 } });
  });

  it("a correct RAM64 passes", () => {
    expect(run({ addressBits: BYTE, size: RAM64 })).toEqual({ ok: true, value: { words: RAM64 } });
  });

  it("repeats with the same project", () => {
    expect(run({})).toEqual(run({}));
  });
});

describe("runMemoryTest fails", () => {
  it("a wrong address decode fails at the first address it cannot hold", () => {
    expect(run({ size: SMALL })).toMatchObject({
      ok: false,
      error: { type: "Mismatch", phase: "read", address: SMALL },
    });
  });

  it("a write without load fails the no-load step", () => {
    const result = run({ alwaysWrite: true });
    expect(result).toMatchObject({
      ok: false,
      error: { type: "Mismatch", phase: "no-load", address: 0 },
    });
  });

  it("names the expected and actual word of a failing step", () => {
    const result = run({ size: SMALL });
    expect(!result.ok && result.error).toMatchObject({
      type: "Mismatch",
      expected: memoryTestValue(SMALL),
      actual: 0,
    });
  });

  it("a chip with other pin names reports the missing pins", () => {
    expect(run({ names: ["d", "ld", "addr"] })).toEqual({
      ok: false,
      error: { type: "MissingPins", missing: ["in", "load", "address"] },
    });
  });

  it("an address pin of another width is a WrongWidth failure", () => {
    expect(run({ addressBits: WORD, size: RAM8 })).toEqual({
      ok: false,
      error: { type: "WrongWidth", pin: "address", expected: NIBBLE },
    });
  });
});

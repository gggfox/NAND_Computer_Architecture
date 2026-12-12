import { describe, expect, it } from "vitest";

import type { BitWidth } from "~/features/projects";
import { newChipId } from "~/shared/ids";

import { memoryTestValue, runMemoryTest } from "./memory-test";
import { chipWith } from "./memory-test.fixtures";
import type { Build } from "./memory-test.fixtures";
import { io, single } from "./to-netlist-source.fixtures";

const WORD = 16;
const NIBBLE = 4;
const BYTE = 8;
const RAM8 = 8;
const RAM64 = 64;
const SMALL = 4;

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

  it("a chip that never settles fails with the step that did not settle", () => {
    expect(run({ ring: true })).toEqual({
      ok: false,
      error: { type: "Unstable", phase: "write", address: 0 },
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

type Widths = readonly [BitWidth, BitWidth, BitWidth];

const pinsOnly = ([inBits, loadBits, outBits]: Widths) => {
  const pins = io(
    [
      ["address", NIBBLE],
      ["in", inBits],
      ["load", loadBits],
    ],
    [["out", outBits]],
  );
  const { host, project } = single({ pins, wires: [] });
  return runMemoryTest(project, host.id);
};

describe("runMemoryTest pin checks", () => {
  it.each([
    { pin: "in", widths: [BYTE, 1, WORD] },
    { pin: "load", widths: [WORD, NIBBLE, WORD] },
    { pin: "out", widths: [WORD, 1, BYTE] },
  ] satisfies { pin: string; widths: Widths }[])(
    "a $pin pin of the wrong width is a WrongWidth failure",
    ({ pin, widths }) => {
      expect(pinsOnly(widths)).toMatchObject({ ok: false, error: { type: "WrongWidth", pin } });
    },
  );

  it("a chip with the right pins but no parts is not runnable", () => {
    expect(pinsOnly([WORD, 1, WORD])).toMatchObject({
      ok: false,
      error: { type: "NotRunnable" },
    });
  });

  it("an unknown chip is a MissingPins failure", () => {
    const { project } = chipWith({});
    expect(runMemoryTest(project, newChipId())).toMatchObject({
      ok: false,
      error: { type: "MissingPins" },
    });
  });
});

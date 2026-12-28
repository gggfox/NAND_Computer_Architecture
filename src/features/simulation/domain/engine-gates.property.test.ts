import { assert, property } from "fast-check";
import { expect, test } from "vitest";

import { createEngine } from "./engine";
import {
  applyInputs,
  gateCase,
  compile,
  readAll,
  referenceOutputs,
  RUN_OPTIONS,
  settleCase,
} from "./engine-property.fixtures";
import type { NetlistSource } from "./netlist";

const NAND: NetlistSource = {
  inputCount: 2,
  nands: [{ a: { kind: "input", index: 0 }, b: { kind: "input", index: 1 } }],
  outputs: [{ kind: "nand", index: 0 }],
};

const GATES: NetlistSource = {
  inputCount: 2,
  nands: [
    { a: { kind: "input", index: 0 }, b: { kind: "input", index: 0 } },
    { a: { kind: "input", index: 1 }, b: { kind: "input", index: 1 } },
    { a: { kind: "input", index: 0 }, b: { kind: "input", index: 1 } },
    { a: { kind: "nand", index: 2 }, b: { kind: "nand", index: 2 } },
    { a: { kind: "nand", index: 0 }, b: { kind: "nand", index: 1 } },
    { a: { kind: "input", index: 0 }, b: { kind: "nand", index: 2 } },
    { a: { kind: "input", index: 1 }, b: { kind: "nand", index: 2 } },
    { a: { kind: "nand", index: 5 }, b: { kind: "nand", index: 6 } },
  ],
  outputs: [
    { kind: "nand", index: 0 },
    { kind: "nand", index: 3 },
    { kind: "nand", index: 4 },
    { kind: "nand", index: 7 },
  ],
};

const SETTLE_BUDGET = 100;
const BIG_BUDGET = 2000;

test("a NAND outputs 1 unless both inputs are 1, for any seed", async () => {
  await assert(
    property(gateCase, ({ first, second, seed }) => {
      const engine = createEngine(compile(NAND), seed);
      applyInputs(engine, [first, second], 0);
      expect(engine.runUntilStable(SETTLE_BUDGET).stable).toBe(true);
      expect(engine.readOutput(0)).toBe(first & second ? 0 : 1);
    }),
    RUN_OPTIONS,
  );
});

test("NOT, AND, OR and XOR built from NANDs match boolean logic", async () => {
  await assert(
    property(gateCase, ({ first, second, seed }) => {
      const engine = createEngine(compile(GATES), seed);
      applyInputs(engine, [first, second], 0);
      expect(engine.runUntilStable(SETTLE_BUDGET).stable).toBe(true);
      expect(readAll(engine, 4)).toEqual([
        first ? 0 : 1,
        first & second,
        first | second,
        first ^ second,
      ]);
    }),
    RUN_OPTIONS,
  );
});

test("an acyclic circuit settles to the reference value for any seed and hold chance", async () => {
  await assert(
    property(settleCase, ({ source, inputs, clock, seed, hold }) => {
      const engine = createEngine(compile(source), seed, { raceHoldProbability: hold });
      applyInputs(engine, inputs, clock);
      expect(engine.runUntilStable(BIG_BUDGET).stable).toBe(true);
      expect(readAll(engine, source.outputs.length)).toEqual(
        referenceOutputs(source, inputs, clock),
      );
    }),
    RUN_OPTIONS,
  );
});

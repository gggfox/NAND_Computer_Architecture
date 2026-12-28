import { assert, property } from "fast-check";
import { expect, test } from "vitest";

import { createEngine } from "./engine";
import {
  acyclicSeedCase,
  budgetCase,
  compile,
  farInputCase,
  MAX_GATES,
  NO_HOLD,
  readAll,
  ringCase,
  RUN_OPTIONS,
} from "./engine-property.fixtures";
import type { NetlistSource, SignalRef } from "./netlist";

const ring = (length: number): NetlistSource => ({
  inputCount: 0,
  nands: Array.from({ length }, (_unused, index) => {
    const previous: SignalRef = { kind: "nand", index: (index + length - 1) % length };
    return { a: previous, b: previous };
  }),
  outputs: [{ kind: "nand", index: 0 }],
});

test("with no hold chance, an acyclic circuit settles within gate count plus one ticks", async () => {
  await assert(
    property(acyclicSeedCase, ({ source, seed }) => {
      const bound = source.nands.length + 1;
      const result = createEngine(compile(source), seed, NO_HOLD).runUntilStable(bound);
      expect(result.stable).toBe(true);
      expect(result.ticks).toBeLessThanOrEqual(bound);
    }),
    RUN_OPTIONS,
  );
});

test("runUntilStable never runs more ticks than its whole-number budget", async () => {
  await assert(
    property(budgetCase, ({ source, seed, budget }) => {
      const engine = createEngine(compile(source), seed);
      const limit = Math.floor(Math.max(0, budget || 0));
      const result = engine.runUntilStable(budget);
      expect(result.ticks).toBeLessThanOrEqual(limit);
      expect(engine.tickCount).toBe(result.ticks);
      expect(result.stable || result.ticks === limit).toBe(true);
    }),
    RUN_OPTIONS,
  );
});

test("an odd ring of NANDs never settles and uses the whole budget", async () => {
  await assert(
    property(ringCase, ({ length, seed, budget: ticks }) => {
      const engine = createEngine(compile(ring(length)), seed, NO_HOLD);
      expect(engine.runUntilStable(ticks)).toEqual({ stable: false, ticks });
    }),
    RUN_OPTIONS,
  );
});

test("inputs outside the circuit are ignored", async () => {
  await assert(
    property(farInputCase, ({ source, index, value }) => {
      const netlist = compile(source);
      const touched = createEngine(netlist, 1, NO_HOLD);
      const untouched = createEngine(netlist, 1, NO_HOLD);
      touched.setInput(index, value);
      touched.runUntilStable(MAX_GATES + 1);
      untouched.runUntilStable(MAX_GATES + 1);
      expect(readAll(touched, source.outputs.length)).toEqual(
        readAll(untouched, source.outputs.length),
      );
    }),
    RUN_OPTIONS,
  );
});

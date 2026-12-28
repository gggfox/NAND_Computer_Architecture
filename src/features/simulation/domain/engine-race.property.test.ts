import { assert, property } from "fast-check";
import { expect, test } from "vitest";

import { createEngine } from "./engine";
import {
  applyStep,
  compile,
  NO_HOLD,
  readAll,
  RUN_OPTIONS,
  runCase,
} from "./engine-property.fixtures";

test("same netlist, seed and steps give identical outputs and tick counts", async () => {
  await assert(
    property(runCase, ({ source, seed, hold, steps }) => {
      const netlist = compile(source);
      const options = { raceHoldProbability: hold };
      const first = createEngine(netlist, seed, options);
      const second = createEngine(netlist, seed, options);
      for (const step of steps) {
        applyStep(first, step);
        applyStep(second, step);
        expect(readAll(first, source.outputs.length)).toEqual(
          readAll(second, source.outputs.length),
        );
        expect(first.tickCount).toBe(second.tickCount);
      }
    }),
    RUN_OPTIONS,
  );
});

test("with no hold chance, the seed never changes the outcome, even with loops", async () => {
  await assert(
    property(runCase, ({ source, seed, otherSeed, steps }) => {
      const netlist = compile(source);
      const first = createEngine(netlist, seed, NO_HOLD);
      const second = createEngine(netlist, otherSeed, NO_HOLD);
      for (const step of steps) {
        applyStep(first, step);
        applyStep(second, step);
      }
      expect(readAll(first, source.outputs.length)).toEqual(readAll(second, source.outputs.length));
    }),
    RUN_OPTIONS,
  );
});

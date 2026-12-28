import {
  array,
  constant,
  constantFrom,
  double,
  integer,
  interruptAfterTimeLimit,
  nat,
  oneof,
  record,
} from "fast-check";
import type { Arbitrary, Parameters } from "fast-check";
import { expect } from "vitest";

import type { Engine } from "./engine";
import { compileNetlist } from "./netlist";
import type { Netlist, NetlistSource, SignalRef } from "./netlist";

type Bit = 0 | 1;

const TIME_LIMIT_MS = 10_000;
/** Fixed seed, run count and time limit keep CI runs repeatable and cheap (ADR 55). */
export const RUN_OPTIONS = {
  numRuns: 150,
  seed: 20_261_210,
  plugins: [interruptAfterTimeLimit(TIME_LIMIT_MS)],
} satisfies Parameters<unknown>;
export const NO_HOLD = { raceHoldProbability: 0 };
export const MAX_GATES = 8;
const MAX_INPUTS = 4;
const MAX_OUTPUTS = 4;
const MAX_STEPS = 40;
const MAX_SETTLE = 30;
const RAW_MAX = 10_000;
const RING_STEP = 2;

const bit: Arbitrary<Bit> = constantFrom<Bit>(0, 1);
const seedArbitrary = integer();

export const compile = (source: NetlistSource): Netlist => {
  const result = compileNetlist(source);
  if (!result.ok) {
    expect.unreachable("generated netlist must compile");
  }
  return result.value;
};

const refAt = (inputCount: number, signalIndex: number): SignalRef => {
  const clockIndex = inputCount;
  if (signalIndex < clockIndex) {
    return { kind: "input", index: signalIndex };
  }
  return signalIndex === clockIndex
    ? { kind: "clock" }
    : { kind: "nand", index: signalIndex - clockIndex - 1 };
};

interface RawCircuit {
  readonly inputCount: number;
  readonly gates: readonly { readonly first: number; readonly second: number }[];
  readonly outputs: readonly number[];
}

const gate = record({ first: nat(RAW_MAX), second: nat(RAW_MAX) });
const gateList = array(gate, { maxLength: MAX_GATES });
const outputList = array(nat(RAW_MAX), { minLength: 1, maxLength: MAX_OUTPUTS });
const rawCircuit: Arbitrary<RawCircuit> = record({
  inputCount: integer({ min: 0, max: MAX_INPUTS }),
  gates: gateList,
  outputs: outputList,
});

const build = (raw: RawCircuit, reach: (position: number) => number): NetlistSource => ({
  inputCount: raw.inputCount,
  nands: raw.gates.map((entry, position) => ({
    a: refAt(raw.inputCount, entry.first % reach(position)),
    b: refAt(raw.inputCount, entry.second % reach(position)),
  })),
  outputs: raw.outputs.map((out) =>
    refAt(raw.inputCount, out % (raw.inputCount + 1 + raw.gates.length)),
  ),
});

const acyclicSource = rawCircuit.map((raw) =>
  build(raw, (position) => raw.inputCount + 1 + position),
);

const anySource = rawCircuit.map((raw) => build(raw, () => raw.inputCount + 1 + raw.gates.length));

const pins = (source: NetlistSource, mask: number): readonly Bit[] =>
  Array.from({ length: source.inputCount }, (_unused, index): Bit => ((mask >> index) & 1 ? 1 : 0));

const holdChance = double({ min: 0, max: 1, noNaN: true });

export type Step =
  | { readonly kind: "input"; readonly index: number; readonly value: Bit }
  | { readonly kind: "clock"; readonly value: Bit }
  | { readonly kind: "tick" }
  | { readonly kind: "settle"; readonly max: number };

const inputStep = record({
  kind: constant<"input">("input"),
  index: integer({ min: -1, max: MAX_INPUTS }),
  value: bit,
});
const clockStep = record({ kind: constant<"clock">("clock"), value: bit });
const tickStep = record({ kind: constant<"tick">("tick") });
const settleStep = record({
  kind: constant<"settle">("settle"),
  max: integer({ min: 0, max: MAX_SETTLE }),
});
const stepList = array(oneof(inputStep, clockStep, tickStep, settleStep), {
  maxLength: MAX_STEPS,
});

export interface SettleCase {
  readonly source: NetlistSource;
  readonly inputs: readonly Bit[];
  readonly clock: Bit;
  readonly seed: number;
  readonly hold: number;
}

export interface RunCase {
  readonly source: NetlistSource;
  readonly seed: number;
  readonly otherSeed: number;
  readonly hold: number;
  readonly steps: readonly Step[];
}

export const settleCase: Arbitrary<SettleCase> = record({
  source: acyclicSource,
  mask: nat(RAW_MAX),
  clock: bit,
  seed: seedArbitrary,
  hold: double({ min: 0, max: 0.5, noNaN: true }),
}).map(({ source, mask, clock, seed, hold }) => ({
  source,
  inputs: pins(source, mask),
  clock,
  seed,
  hold,
}));

export const runCase: Arbitrary<RunCase> = record({
  source: anySource,
  seed: seedArbitrary,
  otherSeed: seedArbitrary,
  hold: holdChance,
  steps: stepList,
});

export const referenceOutputs = (
  source: NetlistSource,
  inputs: readonly Bit[],
  clock: Bit,
): readonly Bit[] => {
  const nandValues: Bit[] = [];
  const valueOf = (ref: SignalRef): Bit => {
    if (ref.kind === "input") {
      return inputs[ref.index] ?? 0;
    }
    if (ref.kind === "clock") {
      return clock;
    }
    return ref.kind === "nand" ? (nandValues[ref.index] ?? 0) : 0;
  };
  for (const nand of source.nands) {
    nandValues.push(valueOf(nand.a) & valueOf(nand.b) ? 0 : 1);
  }
  return source.outputs.map(valueOf);
};

export const readAll = (engine: Engine, count: number): readonly Bit[] =>
  Array.from({ length: count }, (_unused, index) => engine.readOutput(index));

export const applyInputs = (engine: Engine, inputs: readonly Bit[], clock: Bit): void => {
  inputs.forEach((value, index) => {
    engine.setInput(index, value);
  });
  engine.setClock(clock);
};

export const applyStep = (engine: Engine, step: Step): void => {
  switch (step.kind) {
    case "input": {
      engine.setInput(step.index, step.value);
      break;
    }
    case "clock": {
      engine.setClock(step.value);
      break;
    }
    case "tick": {
      engine.tick();
      break;
    }
    case "settle": {
      engine.runUntilStable(step.max);
      break;
    }
  }
};

export interface GateCase {
  readonly first: Bit;
  readonly second: Bit;
  readonly seed: number;
}

export interface CircuitSeedCase {
  readonly source: NetlistSource;
  readonly seed: number;
}

export interface BudgetCase {
  readonly source: NetlistSource;
  readonly seed: number;
  readonly budget: number;
}

export interface RingCase {
  readonly length: number;
  readonly seed: number;
  readonly budget: number;
}

export interface FarInputCase {
  readonly source: NetlistSource;
  readonly index: number;
  readonly value: Bit;
}

const oddLength = integer({ min: 0, max: 4 }).map((half) => half * RING_STEP + 1);
const farIndex = oneof(integer({ min: -50, max: -1 }), integer({ min: 5, max: 50 }));
const anyBudget = oneof(double({ min: -5, max: 40, noNaN: true }), constant(Number.NaN));

export const gateCase: Arbitrary<GateCase> = record({
  first: bit,
  second: bit,
  seed: seedArbitrary,
});
export const acyclicSeedCase: Arbitrary<CircuitSeedCase> = record({
  source: acyclicSource,
  seed: seedArbitrary,
});
export const budgetCase: Arbitrary<BudgetCase> = record({
  source: anySource,
  seed: seedArbitrary,
  budget: anyBudget,
});
export const ringCase: Arbitrary<RingCase> = record({
  length: oddLength,
  seed: seedArbitrary,
  budget: integer({ min: 1, max: 60 }),
});
export const farInputCase: Arbitrary<FarInputCase> = record({
  source: acyclicSource,
  index: farIndex,
  value: bit,
});

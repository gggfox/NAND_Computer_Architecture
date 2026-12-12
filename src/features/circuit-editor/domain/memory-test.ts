import { findChip } from "~/features/projects";
import type { Circuit, Project } from "~/features/projects";
import { compileNetlist, createEngine } from "~/features/simulation";
import type { CompileError, Engine, Netlist } from "~/features/simulation";
import type { ChipId } from "~/shared/ids";
import { err, ok } from "~/shared/result";
import type { Result } from "~/shared/result";

import { ioLayout } from "./io-layout";
import type { IoSlot } from "./io-layout";
import { toNetlistSource } from "./to-netlist-source";
import type { NetlistSourceError } from "./to-netlist-source";

const WORD_BITS = 16;
const WORD_MASK = 0xff_ff;
const SETTLE_TICKS = 1000;
const BASE = 2;
const VALUE_STEP = 0x0f_1b;
const VALUE_BASE = 0x12_34;
const RAM8_PIN_BITS = 4;
const RAM64_PIN_BITS = 8;
const RAM8_WORDS = 8;
const RAM64_WORDS = 64;

export type MemoryTestPhase = "write" | "read" | "no-load" | "neighbour";

export type MemoryTestFailure =
  | { readonly type: "MissingPins"; readonly missing: readonly string[] }
  | { readonly type: "WrongWidth"; readonly pin: string; readonly expected: number }
  | { readonly type: "NotRunnable"; readonly error: NetlistSourceError | CompileError }
  | { readonly type: "Unstable"; readonly phase: MemoryTestPhase; readonly address: number }
  | {
      readonly type: "Mismatch";
      readonly phase: MemoryTestPhase;
      readonly address: number;
      readonly expected: number;
      readonly actual: number;
    };

export interface MemoryTestPass {
  readonly words: number;
}

interface Pins {
  readonly data: IoSlot;
  readonly load: IoSlot;
  readonly address: IoSlot;
  readonly out: IoSlot;
  readonly words: number;
}

const EMPTY_CIRCUIT: Circuit = { pins: [], instances: [], wires: [] };
const REQUIRED = ["in", "load", "address", "out"] as const;

const slotByName = (circuit: Circuit, direction: "inputs" | "outputs", name: string) => {
  const ids = new Set(circuit.pins.filter((pin) => pin.name === name).map((pin) => pin.id));
  return ioLayout(circuit)[direction].find((slot) => ids.has(slot.pinId));
};

/** Pin widths are 1, 4, 8, 16 or 32 bits: a 4-bit address pin tests RAM8, an 8-bit one RAM64. */
const wordsOf = (width: number): number | undefined => {
  if (width === RAM8_PIN_BITS) {
    return RAM8_WORDS;
  }
  return width === RAM64_PIN_BITS ? RAM64_WORDS : undefined;
};

const widthIssue = (pins: Omit<Pins, "words">): MemoryTestFailure | undefined => {
  const wanted = [
    { pin: "in", slot: pins.data, expected: WORD_BITS },
    { pin: "out", slot: pins.out, expected: WORD_BITS },
    { pin: "load", slot: pins.load, expected: 1 },
  ];
  const wrong = wanted.find(({ slot, expected }) => slot.width !== expected);
  if (wrong !== undefined) {
    return { type: "WrongWidth", pin: wrong.pin, expected: wrong.expected };
  }
  return undefined;
};

const withWords = (pins: Omit<Pins, "words">): Result<Pins, MemoryTestFailure> => {
  const issue = widthIssue(pins);
  const words = wordsOf(pins.address.width);
  if (issue !== undefined) {
    return err(issue);
  }
  return words === undefined
    ? err({ type: "WrongWidth", pin: "address", expected: RAM8_PIN_BITS })
    : ok({ ...pins, words });
};

const findPins = (circuit: Circuit): Result<Pins, MemoryTestFailure> => {
  const data = slotByName(circuit, "inputs", "in");
  const load = slotByName(circuit, "inputs", "load");
  const address = slotByName(circuit, "inputs", "address");
  const out = slotByName(circuit, "outputs", "out");
  if (data === undefined || load === undefined || address === undefined || out === undefined) {
    const found = { in: data, load, address, out };
    return err({
      type: "MissingPins",
      missing: REQUIRED.filter((name) => found[name] === undefined),
    });
  }
  return withWords({ data, load, address, out });
};

const setSlot = (engine: Engine, slot: IoSlot, value: number): void => {
  for (let bit = 0; bit < slot.width; bit += 1) {
    engine.setInput(slot.offset + bit, Math.floor(value / BASE ** bit) % BASE === 1 ? 1 : 0);
  }
};

const readSlot = (engine: Engine, slot: IoSlot): number => {
  let sum = 0;
  for (let bit = 0; bit < slot.width; bit += 1) {
    sum += engine.readOutput(slot.offset + bit) * BASE ** bit;
  }
  return sum;
};

/** The word the test writes first at an address; distinct for every address of RAM8 and RAM64. */
export const memoryTestValue = (address: number): number =>
  (VALUE_BASE + (address + 1) * VALUE_STEP) & WORD_MASK;

const invert = (value: number): number => ~value & WORD_MASK;

type Failure = MemoryTestFailure | undefined;
type Step = () => Failure;

interface Store {
  readonly phase: MemoryTestPhase;
  readonly address: number;
  readonly value: number;
  readonly load: 0 | 1;
}

const createRunner = (engine: Engine, pins: Pins) => {
  const settle = (phase: MemoryTestPhase, address: number): Failure =>
    engine.runUntilStable(SETTLE_TICKS).stable ? undefined : { type: "Unstable", phase, address };
  const pulse = (phase: MemoryTestPhase, address: number): Failure => {
    for (const level of [0, 1, 0] as const) {
      engine.setClock(level);
      const failure = settle(phase, address);
      if (failure !== undefined) {
        return failure;
      }
    }
    return undefined;
  };
  const store = ({ phase, address, value, load }: Store): Failure => {
    setSlot(engine, pins.address, address);
    setSlot(engine, pins.data, value);
    setSlot(engine, pins.load, load);
    const failure = settle(phase, address) ?? pulse(phase, address);
    setSlot(engine, pins.load, 0);
    return failure ?? settle(phase, address);
  };
  const check = (phase: MemoryTestPhase, address: number, expected: number): Failure => {
    setSlot(engine, pins.address, address);
    const failure = settle(phase, address);
    const actual = readSlot(engine, pins.out);
    const mismatch: Failure =
      actual === expected ? undefined : { type: "Mismatch", phase, address, expected, actual };
    return failure ?? mismatch;
  };
  return { store, check };
};

type Runner = ReturnType<typeof createRunner>;

const firstFailure = (steps: readonly Step[]): Failure => {
  for (const step of steps) {
    const failure = step();
    if (failure !== undefined) {
      return failure;
    }
  }
  return undefined;
};

interface Plan {
  readonly runner: Runner;
  /** Addresses the test has overwritten with the inverted word. */
  readonly flipped: Set<number>;
}

interface Write {
  readonly phase: MemoryTestPhase;
  readonly address: number;
  readonly value: number;
  readonly load: 0 | 1;
}

const writeStep =
  ({ runner }: Plan, write: Write): Step =>
  () =>
    runner.store(write);

const readStep =
  (plan: Plan, phase: MemoryTestPhase, address: number): Step =>
  () =>
    plan.runner.check(phase, address, wordAt(plan, address));

const wordAt = ({ flipped }: Plan, address: number): number =>
  flipped.has(address) ? invert(memoryTestValue(address)) : memoryTestValue(address);

const neighbours = (plan: Plan, address: number, bits: number): readonly Step[] => {
  const around = Array.from({ length: bits }, (_unused, bit) => address ^ (1 << bit));
  const value = invert(memoryTestValue(address));
  return [
    () => {
      plan.flipped.add(address);
      return plan.runner.store({ phase: "neighbour", address, value, load: 1 });
    },
    readStep(plan, "neighbour", address),
    ...around.map((other) => readStep(plan, "neighbour", other)),
  ];
};

/** Writes distinct words, reads them back, then checks that no write changes another word. */
const sequence = (words: number, runner: Runner): Failure => {
  const addresses = Array.from({ length: words }, (_unused, address) => address);
  const plan: Plan = { runner, flipped: new Set() };
  const bits = Math.log2(words);
  return firstFailure([
    ...addresses.map((address) =>
      writeStep(plan, { phase: "write", address, value: wordAt(plan, address), load: 1 }),
    ),
    ...addresses.map((address) => readStep(plan, "read", address)),
    ...addresses.flatMap((address) => [
      writeStep(plan, {
        phase: "no-load",
        address,
        value: invert(wordAt(plan, address)),
        load: 0,
      }),
      readStep(plan, "no-load", address),
    ]),
    ...addresses.flatMap((address) => neighbours(plan, address, bits)),
  ]);
};

/**
 * Runs the fixed memory test on a chip with pins in[16], load, address[3 or 6] and out[16].
 * The result depends only on the chip and the project seed, so it repeats (ADR 15).
 */
const compile = (project: Project, chipId: ChipId): Result<Netlist, MemoryTestFailure> => {
  const flat = toNetlistSource(project, chipId);
  if (!flat.ok) {
    return err({ type: "NotRunnable", error: flat.error });
  }
  const compiled = compileNetlist(flat.value.source);
  return compiled.ok ? compiled : err({ type: "NotRunnable", error: compiled.error });
};

const execute = (
  netlist: Netlist,
  seed: number,
  pins: Pins,
): Result<MemoryTestPass, MemoryTestFailure> => {
  const { words } = pins;
  const failure = sequence(words, createRunner(createEngine(netlist, seed), pins));
  return failure === undefined ? ok({ words }) : err(failure);
};

export const runMemoryTest = (
  project: Project,
  chipId: ChipId,
): Result<MemoryTestPass, MemoryTestFailure> => {
  const pins = findPins(findChip(project, chipId)?.draft ?? EMPTY_CIRCUIT);
  const netlist = compile(project, chipId);
  if (!pins.ok) {
    return pins;
  }
  return netlist.ok ? execute(netlist.value, project.seed, pins.value) : netlist;
};

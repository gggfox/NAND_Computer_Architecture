import { cloneMemory } from "./memory";
import type { Memory, MemoryWord } from "./memory";
import type { MemoryBlock, Netlist } from "./netlist";
import { createPrng } from "./prng";

/** Chance that a changing NAND keeps its old value this tick; breaks symmetric races (ADR 15). */
export const RACE_HOLD_PROBABILITY = 0.125;

export interface EngineOptions {
  readonly raceHoldProbability?: number;
}

export interface SettleResult {
  readonly stable: boolean;
  readonly ticks: number;
}

export interface Engine {
  readonly setInput: (index: number, value: 0 | 1) => void;
  readonly setClock: (value: 0 | 1) => void;
  readonly tick: () => void;
  readonly runUntilStable: (maxTicks: number) => SettleResult;
  readonly readOutput: (index: number) => 0 | 1;
  readonly tickCount: number;
  /** The words of memory block `block` that are not 0, in address order; empty for an unknown block. */
  readonly memoryWords: (block: number) => readonly MemoryWord[];
}

/** Preallocated simulation state. Only the typed arrays' contents change after creation. */
interface Core {
  readonly netlist: Netlist;
  readonly signals: Uint8Array;
  readonly next: Uint8Array;
  readonly random: () => number;
  readonly holdProbability: number;
  readonly memories: readonly Memory[];
  readonly memoryNext: Uint8Array;
}

const BASE = 2;

/** Out-of-range reads are low; keeps the hot loop free of `undefined` branches. */
const at = (array: Int32Array | Uint8Array, index: number): number => array[index] ?? 0;

/** Phase 1: every NAND reads only the previous tick's signals (one-tick gate delay, ADR 2). */
const evaluate = ({ netlist, signals, next }: Core): void => {
  const { nandCount, nandA, nandB } = netlist;
  for (let gate = 0; gate < nandCount; gate += 1) {
    next[gate] = 1 - (at(signals, at(nandA, gate)) & at(signals, at(nandB, gate)));
  }
};

const wordAt = (signals: Uint8Array, indexes: Int32Array): number => {
  let value = 0;
  for (let bit = 0; bit < indexes.length; bit += 1) {
    value += at(signals, at(indexes, bit)) * BASE ** bit;
  }
  return value;
};

const evaluateMemory = (
  { signals, memoryNext }: Core,
  block: MemoryBlock,
  memory: Memory,
): void => {
  const address = wordAt(signals, block.address);
  if (block.clock >= 0) {
    memory.clock({
      address,
      dataIn: wordAt(signals, block.dataIn),
      write: at(signals, block.write) === 1,
      clock: at(signals, block.clock) === 1,
    });
  }
  const word = memory.read(address);
  const base = block.out - signals.length + memoryNext.length;
  for (let bit = 0; bit < memory.spec.wordWidth; bit += 1) {
    memoryNext[base + bit] = Math.floor(word / BASE ** bit) % BASE;
  }
};

/** Phase 1, memory part: a block reads the previous tick's address, data in, write and clock. */
const evaluateMemories = (core: Core): void => {
  for (const [index, block] of core.netlist.memories.entries()) {
    const memory = core.memories[index];
    if (memory !== undefined) {
      evaluateMemory(core, block, memory);
    }
  }
};

/** Phase 2, memory part: data out follows the memory after one tick, with no race hold. */
const commitMemories = ({ signals, memoryNext }: Core): boolean => {
  const first = signals.length - memoryNext.length;
  let quiet = true;
  for (let bit = 0; bit < memoryNext.length; bit += 1) {
    const value = at(memoryNext, bit);
    if (value !== at(signals, first + bit)) {
      quiet = false;
      signals[first + bit] = value;
    }
  }
  return quiet;
};

/** Phase 2: commit changes, each held back with a seeded probability. Returns true when quiet. */
const commit = ({ netlist, signals, next, random, holdProbability }: Core): boolean => {
  const { inputCount, nandCount } = netlist;
  let quiet = true;
  for (let gate = 0; gate < nandCount; gate += 1) {
    const value = at(next, gate);
    if (value !== at(signals, inputCount + 1 + gate)) {
      quiet = false;
      if (random() >= holdProbability) {
        signals[inputCount + 1 + gate] = value;
      }
    }
  }
  return quiet;
};

/** A tick budget as a whole number of ticks; negative and NaN budgets run no ticks. */
const wholeTicks = (maxTicks: number): number => Math.floor(Math.max(0, maxTicks || 0));

const createCore = (netlist: Netlist, seed: number, options?: EngineOptions): Core => ({
  netlist,
  signals: new Uint8Array(netlist.inputCount + 1 + netlist.nandCount + netlist.memoryBitCount),
  next: new Uint8Array(netlist.nandCount),
  random: createPrng(seed),
  holdProbability: options?.raceHoldProbability ?? RACE_HOLD_PROBABILITY,
  memories: netlist.memories.map((block) => cloneMemory(block.template)),
  memoryNext: new Uint8Array(netlist.memoryBitCount),
});

/**
 * Unit-delay NAND engine. All state is preallocated in typed arrays; `tick` allocates nothing.
 * `runUntilStable` stops at the first tick where nothing changed and nothing was held, and is
 * bounded by `maxTicks`, so oscillating circuits cannot hang the caller.
 */
export const createEngine = (netlist: Netlist, seed: number, options?: EngineOptions): Engine => {
  const core = createCore(netlist, seed, options);
  let tickCount = 0;
  const step = (): boolean => {
    evaluate(core);
    evaluateMemories(core);
    tickCount += 1;
    const quietGates = commit(core);
    return commitMemories(core) && quietGates;
  };
  return {
    setInput: (index, value) => {
      if (index >= 0 && index < netlist.inputCount) {
        core.signals[index] = value;
      }
    },
    setClock: (value) => {
      core.signals[netlist.inputCount] = value;
    },
    tick: () => {
      step();
    },
    runUntilStable: (maxTicks) => {
      const limit = wholeTicks(maxTicks);
      for (let ticks = 1; ticks <= limit; ticks += 1) {
        if (step()) {
          return { stable: true, ticks };
        }
      }
      return { stable: false, ticks: limit };
    },
    readOutput: (index) => (at(core.signals, at(netlist.outputs, index)) === 1 ? 1 : 0),
    memoryWords: (block) => core.memories[block]?.changedWords() ?? [],
    get tickCount() {
      return tickCount;
    },
  };
};

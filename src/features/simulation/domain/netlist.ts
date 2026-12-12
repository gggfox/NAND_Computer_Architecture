import { err, ok } from "~/shared/result";
import type { Result } from "~/shared/result";

import { createMemory } from "./memory";
import type { Memory, MemorySpec, MemoryWord } from "./memory";

export type SignalRef =
  | { readonly kind: "input"; readonly index: number }
  | { readonly kind: "clock" }
  | { readonly kind: "nand"; readonly index: number }
  | { readonly kind: "memory"; readonly block: number; readonly bit: number };

/**
 * A ROM or RAM block. The address and data-in bits are listed from bit 0. `write` and `clock`
 * are for a RAM only. `words` is the starting content; only the words that are not 0 matter.
 */
export interface MemorySource {
  readonly spec: MemorySpec;
  readonly words: readonly MemoryWord[];
  readonly address: readonly SignalRef[];
  readonly dataIn: readonly SignalRef[];
  readonly write?: SignalRef | undefined;
  readonly clock?: SignalRef | undefined;
}

/** The engine's own input format; it knows nothing about projects or chips. */
export interface NetlistSource {
  readonly inputCount: number;
  readonly nands: readonly { readonly a: SignalRef; readonly b: SignalRef }[];
  readonly outputs: readonly SignalRef[];
  readonly memories?: readonly MemorySource[] | undefined;
}

/** A memory block after compiling: signal indexes, and a memory to copy for each engine. */
export interface MemoryBlock {
  readonly template: Memory;
  readonly address: Int32Array;
  readonly dataIn: Int32Array;
  /** The write and clock signals; `NOT_FOUND` for a ROM. */
  readonly write: number;
  readonly clock: number;
  /** The signal index of data out bit 0; the bits follow in order. */
  readonly out: number;
}

/** Signal index layout is `[inputs..., clock, nand outputs..., memory data out bits...]`. */
export interface Netlist {
  readonly inputCount: number;
  readonly nandCount: number;
  readonly nandA: Int32Array;
  readonly nandB: Int32Array;
  readonly outputs: Int32Array;
  readonly memories: readonly MemoryBlock[];
  readonly memoryBitCount: number;
}

export type CompileError =
  | { readonly type: "SignalOutOfRange"; readonly ref: SignalRef }
  | { readonly type: "InvalidInputCount"; readonly inputCount: number }
  | { readonly type: "InvalidMemory"; readonly block: number };

const NOT_FOUND = -1;

const inRange = (index: number, count: number): boolean =>
  Number.isInteger(index) && index >= 0 && index < count;

/** Where each memory block's data out bits start, and how many bits each block has. */
interface MemoryLayout {
  readonly starts: readonly number[];
  readonly widths: readonly number[];
}

const layoutOfMemories = (memories: readonly MemorySource[]): MemoryLayout => {
  const widths = memories.map((memory) => memory.spec.wordWidth);
  const starts = widths.map((_width, block) =>
    widths.slice(0, block).reduce((sum, width) => sum + width, 0),
  );
  return { starts, widths };
};

interface Sizes {
  readonly inputCount: number;
  readonly nandCount: number;
  readonly memory: MemoryLayout;
}

/** Maps a ref to its signal index, or NOT_FOUND when it points outside the netlist. */
const signalIndexer =
  ({ inputCount, nandCount, memory }: Sizes) =>
  (ref: SignalRef): number => {
    if (ref.kind === "input") {
      return inRange(ref.index, inputCount) ? ref.index : NOT_FOUND;
    }
    if (ref.kind === "clock") {
      return inputCount;
    }
    if (ref.kind === "nand") {
      return inRange(ref.index, nandCount) ? inputCount + 1 + ref.index : NOT_FOUND;
    }
    const start = memory.starts[ref.block];
    const width = memory.widths[ref.block];
    return start === undefined || width === undefined || !inRange(ref.bit, width)
      ? NOT_FOUND
      : inputCount + 1 + nandCount + start + ref.bit;
  };

type Indexer = (ref: SignalRef) => number;

/** Resolves every ref into a typed array; returns the first out-of-range ref instead, if any. */
const resolveAll = (
  refs: readonly SignalRef[],
  indexOf: Indexer,
): Result<Int32Array, SignalRef> => {
  const target = new Int32Array(refs.length);
  const bad = refs.find((ref, position) => {
    target[position] = indexOf(ref);
    return target[position] === NOT_FOUND;
  });
  return bad === undefined ? ok(target) : err(bad);
};

const outOfRange = (ref: SignalRef): Result<never, CompileError> =>
  err({ type: "SignalOutOfRange", ref });

/** Resolves the NAND inputs and the outputs of a netlist whose `inputCount` is already valid. */
const resolveSignals = (
  src: NetlistSource,
  indexOf: Indexer,
): Result<Pick<Netlist, "nandA" | "nandB" | "outputs">, SignalRef> => {
  const nandA = resolveAll(
    src.nands.map((nand) => nand.a),
    indexOf,
  );
  const nandB = resolveAll(
    src.nands.map((nand) => nand.b),
    indexOf,
  );
  const outputs = resolveAll(src.outputs, indexOf);
  if (!nandA.ok) {
    return nandA;
  }
  if (!nandB.ok) {
    return nandB;
  }
  return outputs.ok
    ? ok({ nandA: nandA.value, nandB: nandB.value, outputs: outputs.value })
    : outputs;
};

const MAX_ADDRESS_BITS = 16;

/** A RAM needs data in matching its word width, a write and a clock; a ROM needs neither. */
const wiredFor = (source: MemorySource): boolean =>
  source.address.length <= MAX_ADDRESS_BITS &&
  (source.spec.kind === "rom" ||
    (source.dataIn.length === source.spec.wordWidth &&
      source.write !== undefined &&
      source.clock !== undefined));

const noSignal = (ref: SignalRef | undefined, indexOf: Indexer): number =>
  ref === undefined ? NOT_FOUND : indexOf(ref);

interface BlockContext {
  readonly indexOf: Indexer;
  readonly out: number;
  readonly block: number;
}

const compileBlock = (
  source: MemorySource,
  { indexOf, out, block }: BlockContext,
): Result<MemoryBlock, CompileError> => {
  const memory = createMemory(source.spec, source.words);
  if (!memory.ok || !wiredFor(source)) {
    return err({ type: "InvalidMemory", block });
  }
  const address = resolveAll(source.address, indexOf);
  const dataIn = resolveAll(source.dataIn, indexOf);
  if (!address.ok) {
    return outOfRange(address.error);
  }
  if (!dataIn.ok) {
    return outOfRange(dataIn.error);
  }
  return ok({
    template: memory.value,
    address: address.value,
    dataIn: dataIn.value,
    write: noSignal(source.write, indexOf),
    clock: noSignal(source.clock, indexOf),
    out,
  });
};

const compileMemories = (
  memories: readonly MemorySource[],
  sizes: Sizes,
): Result<readonly MemoryBlock[], CompileError> => {
  const indexOf = signalIndexer(sizes);
  const base = sizes.inputCount + 1 + sizes.nandCount;
  const blocks: MemoryBlock[] = [];
  for (const [block, source] of memories.entries()) {
    const start = sizes.memory.starts[block] ?? 0;
    const compiled = compileBlock(source, { indexOf, out: base + start, block });
    if (!compiled.ok) {
      return compiled;
    }
    blocks.push(compiled.value);
  }
  return ok(blocks);
};

export const compileNetlist = (src: NetlistSource): Result<Netlist, CompileError> => {
  if (!Number.isInteger(src.inputCount) || src.inputCount < 0) {
    return err({ type: "InvalidInputCount", inputCount: src.inputCount });
  }
  const sources = src.memories ?? [];
  const memory = layoutOfMemories(sources);
  const sizes: Sizes = { inputCount: src.inputCount, nandCount: src.nands.length, memory };
  const resolved = resolveSignals(src, signalIndexer(sizes));
  if (!resolved.ok) {
    return outOfRange(resolved.error);
  }
  const blocks = compileMemories(sources, sizes);
  return blocks.ok
    ? ok({
        inputCount: src.inputCount,
        nandCount: sizes.nandCount,
        ...resolved.value,
        memories: blocks.value,
        memoryBitCount: memory.widths.reduce((sum, width) => sum + width, 0),
      })
    : blocks;
};

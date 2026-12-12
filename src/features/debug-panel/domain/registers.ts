import type { RegisterSpec } from "~/features/isa";

/** The part of an `Isa` that the debug panel reads. */
export interface DebugIsa {
  readonly name: string;
  readonly registers: readonly RegisterSpec[];
  readonly probeNames: readonly string[];
}

/** A register row: `value` is undefined when no chip carries the probe name. */
export interface RegisterRow {
  readonly name: string;
  readonly width: number;
  readonly value: number | undefined;
}

export interface RegisterReading {
  readonly rows: readonly RegisterRow[];
  /** Required probe names that no chip carries, in the order the `Isa` lists them. */
  readonly missing: readonly string[];
}

const HEX_BITS = 4;
const HEX_RADIX = 16;

/** Hex digits of `value`, padded to the width of the register. */
export const hexOf = (value: number, width: number): string =>
  value
    .toString(HEX_RADIX)
    .toUpperCase()
    .padStart(Math.ceil(width / HEX_BITS), "0");

/**
 * Pairs each probe that the `Isa` requires with its live value. A register shows a row when its
 * name is a probe name; a probe that is not a register (the program counter) only counts as missing.
 */
export const readRegisters = (
  isa: Readonly<DebugIsa>,
  probes: Readonly<ReadonlyMap<string, number>>,
): RegisterReading => ({
  rows: isa.registers.map(({ name, width }) => ({ name, width, value: probes.get(name) })),
  missing: isa.probeNames.filter((name) => !probes.has(name)),
});

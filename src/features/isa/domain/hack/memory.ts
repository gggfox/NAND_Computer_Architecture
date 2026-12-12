import { WORD_WIDTH } from "./tables";

const WORD_MASK = (1 << WORD_WIDTH) - 1;

export interface HackMemory {
  readonly size: number;
  readonly read: (address: number) => number;
  readonly write: (address: number, value: number) => HackMemory;
}

const fromWords = (cells: readonly number[]): HackMemory => ({
  size: cells.length,
  read: (address) => cells[address] ?? 0,
  write: (address, value) =>
    fromWords(cells.map((cell, index) => (index === address ? value & WORD_MASK : cell))),
});

export const createHackRam = (size: number, initial: readonly number[] = []): HackMemory =>
  fromWords(Array.from({ length: size }, (_unused, index) => (initial[index] ?? 0) & WORD_MASK));

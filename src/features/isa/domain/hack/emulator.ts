import { err, ok } from "~/shared/result";
import type { Result } from "~/shared/result";

import type { StepError } from "../isa";
import type { HackMemory } from "./memory";
import { BINARY_RADIX, COMP_FROM_BITS, WORD_WIDTH } from "./tables";

export interface HackState {
  readonly registerA: number;
  readonly registerD: number;
  readonly pc: number;
  readonly ram: HackMemory;
  readonly rom: readonly number[];
}

const WORD_MASK = (1 << WORD_WIDTH) - 1;
const SIGN_BIT = 1 << (WORD_WIDTH - 1);
const FIELD_MASK = 0b111;
const C_PREFIX = FIELD_MASK;
const PREFIX_SHIFT = 13;
const A_INSTRUCTION_FLAG = 1 << (WORD_WIDTH - 1);
const COMP_SHIFT = 6;
const COMP_MASK = 0b111_1111;
const DEST_SHIFT = 3;
const BIT = 1;
const SELECT_M = 6;
const ZERO_X = 5;
const NOT_X = 4;
const ZERO_Y = 3;
const NOT_Y = 2;
const ADD = 1;
const NOT_OUT = 0;
const DEST_A = 2;
const DEST_D = 1;
const DEST_M = 0;
const JUMP_LESS = 2;
const JUMP_EQUAL = 1;
const JUMP_GREATER = 0;

const VALID_COMPS: ReadonlySet<number> = new Set(
  [...COMP_FROM_BITS.keys()].map((bits) => Number.parseInt(bits, BINARY_RADIX)),
);

const bitOf = (value: number, position: number): boolean => ((value >> position) & BIT) === BIT;

interface Decoded {
  readonly comp: number;
  readonly dest: number;
  readonly jump: number;
}

const decode = (word: number): Decoded => ({
  comp: (word >> COMP_SHIFT) & COMP_MASK,
  dest: (word >> DEST_SHIFT) & FIELD_MASK,
  jump: word & FIELD_MASK,
});

const alu = (comp: number, x: number, y: number): number => {
  const left = bitOf(comp, ZERO_X) ? 0 : x;
  const right = bitOf(comp, ZERO_Y) ? 0 : y;
  const xIn = bitOf(comp, NOT_X) ? ~left : left;
  const yIn = bitOf(comp, NOT_Y) ? ~right : right;
  const raw = bitOf(comp, ADD) ? xIn + yIn : xIn & yIn;
  return (bitOf(comp, NOT_OUT) ? ~raw : raw) & WORD_MASK;
};

const toSigned = (value: number): number =>
  (value & SIGN_BIT) === 0 ? value : value - (WORD_MASK + 1);

const jumps = (jump: number, value: number): boolean => {
  const signed = toSigned(value);
  return (
    (bitOf(jump, JUMP_LESS) && signed < 0) ||
    (bitOf(jump, JUMP_EQUAL) && signed === 0) ||
    (bitOf(jump, JUMP_GREATER) && signed > 0)
  );
};

const usesMemory = (decoded: Decoded): boolean =>
  bitOf(decoded.comp, SELECT_M) || bitOf(decoded.dest, DEST_M);

const stepA = (state: HackState, word: number): Result<HackState, StepError> =>
  ok({ ...state, registerA: word, pc: state.pc + 1 });

const stepC = (state: HackState, word: number): Result<HackState, StepError> => {
  const decoded = decode(word);
  if (word >> PREFIX_SHIFT !== C_PREFIX || !VALID_COMPS.has(decoded.comp)) {
    return err({ type: "InvalidInstruction", word });
  }
  const address = state.registerA;
  if (usesMemory(decoded) && address >= state.ram.size) {
    return err({ type: "AddressOutOfRange", address, size: state.ram.size });
  }
  const y = bitOf(decoded.comp, SELECT_M) ? state.ram.read(address) : state.registerA;
  const value = alu(decoded.comp, state.registerD, y);
  return ok({
    registerA: bitOf(decoded.dest, DEST_A) ? value : state.registerA,
    registerD: bitOf(decoded.dest, DEST_D) ? value : state.registerD,
    pc: jumps(decoded.jump, value) ? state.registerA : state.pc + 1,
    ram: bitOf(decoded.dest, DEST_M) ? state.ram.write(address, value) : state.ram,
    rom: state.rom,
  });
};

export const stepHack = (state: HackState): Result<HackState, StepError> => {
  const word = state.rom[state.pc];
  if (word === undefined) {
    return err({ type: "PcOutOfRom", pc: state.pc, romSize: state.rom.length });
  }
  if (!Number.isInteger(word) || word < 0 || word > WORD_MASK) {
    return err({ type: "WordOutOfRange", word });
  }
  return (word & A_INSTRUCTION_FLAG) === 0 ? stepA(state, word) : stepC(state, word);
};

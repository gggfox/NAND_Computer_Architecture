import { ok } from "~/shared/result";

import type { CpuRunner } from "../compare";
import { createHackRam } from "./memory";
import type { HackMemory } from "./memory";

const WORD_MASK = 0xff_ff;
const PROBE_A = "A";
const PROBE_D = "D";
const RAM_SIZE = 16_384;

const BIT = {
  cInstruction: 15,
  selectM: 12,
  zeroX: 11,
  negateX: 10,
  zeroY: 9,
  negateY: 8,
  useAdder: 7,
  negateOut: 6,
  destA: 5,
  destD: 4,
  destM: 3,
  jumpLess: 2,
  jumpEqual: 1,
  jumpGreater: 0,
} as const;

interface CpuState {
  readonly regA: number;
  readonly regD: number;
  readonly pc: number;
  readonly ram: HackMemory;
}

interface AluInputs {
  readonly left: number;
  readonly right: number;
}

type Combine = (inputs: AluInputs) => number;

const bit = (word: number, index: number): boolean => ((word >> index) & 1) === 1;

const adder: Combine = ({ left, right }) => left + right;
const brokenAdder: Combine = ({ left, right }) => left | right;
const gate: Combine = ({ left, right }) => left & right;

const prepare = (word: number, inputs: AluInputs): AluInputs => {
  const left = bit(word, BIT.zeroX) ? 0 : inputs.left;
  const right = bit(word, BIT.zeroY) ? 0 : inputs.right;
  return {
    left: bit(word, BIT.negateX) ? ~left & WORD_MASK : left,
    right: bit(word, BIT.negateY) ? ~right & WORD_MASK : right,
  };
};

const alu = (word: number, inputs: AluInputs, adding: Combine): number => {
  const out = (bit(word, BIT.useAdder) ? adding : gate)(prepare(word, inputs)) & WORD_MASK;
  return bit(word, BIT.negateOut) ? ~out & WORD_MASK : out;
};

const isNegative = (value: number): boolean => bit(value, BIT.cInstruction);

const wantsJump = (word: number, value: number): boolean =>
  (bit(word, BIT.jumpLess) && isNegative(value)) ||
  (bit(word, BIT.jumpEqual) && value === 0) ||
  (bit(word, BIT.jumpGreater) && value !== 0 && !isNegative(value));

const runC = (state: CpuState, word: number, adding: Combine): CpuState => {
  const right = bit(word, BIT.selectM) ? state.ram.read(state.regA) : state.regA;
  const out = alu(word, { left: state.regD, right }, adding);
  return {
    regA: bit(word, BIT.destA) ? out : state.regA,
    regD: bit(word, BIT.destD) ? out : state.regD,
    pc: wantsJump(word, out) ? state.regA : state.pc + 1,
    ram: bit(word, BIT.destM) ? state.ram.write(state.regA, out) : state.ram,
  };
};

const runInstructionOn = (state: CpuState, word: number, adding: Combine): CpuState =>
  bit(word, BIT.cInstruction)
    ? runC(state, word, adding)
    : { ...state, regA: word, pc: state.pc + 1 };

export const createHackCpu = (
  rom: readonly number[],
  options?: { readonly broken?: boolean },
): CpuRunner => {
  const adding = options?.broken === true ? brokenAdder : adder;
  let state: CpuState = { regA: 0, regD: 0, pc: 0, ram: createHackRam(RAM_SIZE) };
  return {
    probeNames: ["A", "D", "PC"],
    runInstruction: () => {
      state = runInstructionOn(state, rom[state.pc] ?? 0, adding);
      return ok({ [PROBE_A]: state.regA, [PROBE_D]: state.regD, PC: state.pc });
    },
  };
};

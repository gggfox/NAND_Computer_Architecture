import { describe, expect, it } from "vitest";

import { deepFreeze } from "~/shared/testing/deep-freeze";

import type { HackState } from "./emulator";
import { hackIsa } from "./hack";
import { COURSE_COMPS, MAX_PROGRAM, SUM_PROGRAM, words } from "./hack.fixtures";
import { createHackRam } from "./memory";

const WORD = 65_535;
const SIGN = 32_768;
const MAX_POSITIVE = 32_767;

const wrap = (value: number): number => value & WORD;

type Alu = (dReg: number, yIn: number) => number;

const COMP_REFERENCE: ReadonlyMap<string, Alu> = new Map<string, Alu>([
  ["0", () => 0],
  ["1", () => 1],
  ["-1", () => -1],
  ["D", (dReg) => dReg],
  ["A", (_dReg, yIn) => yIn],
  ["M", (_dReg, yIn) => yIn],
  ["!D", (dReg) => ~dReg],
  ["!A", (_dReg, yIn) => ~yIn],
  ["!M", (_dReg, yIn) => ~yIn],
  ["-D", (dReg) => -dReg],
  ["-A", (_dReg, yIn) => -yIn],
  ["-M", (_dReg, yIn) => -yIn],
  ["D+1", (dReg) => dReg + 1],
  ["A+1", (_dReg, yIn) => yIn + 1],
  ["M+1", (_dReg, yIn) => yIn + 1],
  ["D-1", (dReg) => dReg - 1],
  ["A-1", (_dReg, yIn) => yIn - 1],
  ["M-1", (_dReg, yIn) => yIn - 1],
  ["D+A", (dReg, yIn) => dReg + yIn],
  ["D+M", (dReg, yIn) => dReg + yIn],
  ["D-A", (dReg, yIn) => dReg - yIn],
  ["D-M", (dReg, yIn) => dReg - yIn],
  ["A-D", (dReg, yIn) => yIn - dReg],
  ["M-D", (dReg, yIn) => yIn - dReg],
  ["D&A", (dReg, yIn) => dReg & yIn],
  ["D&M", (dReg, yIn) => dReg & yIn],
  ["D|A", (dReg, yIn) => dReg | yIn],
  ["D|M", (dReg, yIn) => dReg | yIn],
]);

const DEST_FIELDS = ["", "M", "D", "MD", "A", "AM", "AD", "AMD"];
const JUMP_FIELDS = ["", "JGT", "JEQ", "JGE", "JLT", "JNE", "JLE", "JMP"];

interface Inputs {
  readonly regA: number;
  readonly regD: number;
  readonly cell: number;
}

const INPUTS: readonly Inputs[] = [
  { regA: 3, regD: 5, cell: 7 },
  { regA: 4, regD: MAX_POSITIVE, cell: 1 },
  { regA: 2, regD: 0, cell: WORD },
  { regA: 1, regD: SIGN, cell: SIGN },
  { regA: 5, regD: 1, cell: 0 },
];

const RAM_SIZE = 8;
const START_PC = 0;

const stateFor = (rom: readonly number[], inputs: Inputs): HackState => {
  const cells = Array.from({ length: RAM_SIZE }, () => 0);
  cells[inputs.regA] = inputs.cell;
  return {
    registerA: inputs.regA,
    registerD: inputs.regD,
    pc: START_PC,
    ram: createHackRam(RAM_SIZE, cells),
    rom,
  };
};

const blank: Inputs = { regA: 0, regD: 0, cell: 0 };

const stepOk = (state: HackState): HackState => {
  const result = hackIsa.step(state);
  expect(result.ok).toBe(true);
  return result.ok ? result.value : state;
};

const SIGNED_TESTS: Readonly<Record<string, (signed: number) => boolean>> = {
  "": () => false,
  JGT: (signed) => signed > 0,
  JEQ: (signed) => signed === 0,
  JGE: (signed) => signed >= 0,
  JLT: (signed) => signed < 0,
  JNE: (signed) => signed !== 0,
  JLE: (signed) => signed <= 0,
  JMP: () => true,
};

const jumpTaken = (jump: string, value: number): boolean => {
  const signed = value >= SIGN ? value - (WORD + 1) : value;
  return SIGNED_TESTS[jump]?.(signed) ?? false;
};

const instruction = (dest: string, comp: string, jump: string): string =>
  `${dest === "" ? "" : `${dest}=`}${comp}${jump === "" ? "" : `;${jump}`}`;

interface Case {
  readonly comp: string;
  readonly dest: string;
  readonly jump: string;
  readonly inputs: Inputs;
}

const expectCase = ({ comp, dest, jump, inputs }: Case): void => {
  const text = instruction(dest, comp, jump);
  const yIn = comp.includes("M") ? inputs.cell : inputs.regA;
  const value = wrap(COMP_REFERENCE.get(comp)?.(inputs.regD, yIn) ?? Number.NaN);
  const after = stepOk(stateFor(words(text), inputs));
  const label = `${text} ${JSON.stringify(inputs)}`;
  expect(after.registerA, label).toBe(dest.includes("A") ? value : inputs.regA);
  expect(after.registerD, label).toBe(dest.includes("D") ? value : inputs.regD);
  expect(after.ram.read(inputs.regA), label).toBe(dest.includes("M") ? value : inputs.cell);
  expect(after.pc, label).toBe(jumpTaken(jump, value) ? inputs.regA : START_PC + 1);
};

describe("hack step: every comp, dest and jump", () => {
  it("covers every comp of the course table", () => {
    expect([...COMP_REFERENCE.keys()].toSorted()).toEqual([...COURSE_COMPS].toSorted());
  });

  it.each(COURSE_COMPS)("computes comp %s with every dest and jump", (comp) => {
    for (const dest of DEST_FIELDS) {
      for (const jump of JUMP_FIELDS) {
        for (const inputs of INPUTS) {
          expectCase({ comp, dest, jump, inputs });
        }
      }
    }
  });
});

describe("hack step: A-instruction and wrap", () => {
  it("loads the constant into A and moves to the next line", () => {
    const state = stateFor(words("@5\n@32767"), { regA: 0, regD: 9, cell: 0 });
    const first = stepOk(state);
    expect(first.registerA).toBe(5);
    expect(first.pc).toBe(1);
    expect(stepOk(first).registerA).toBe(32_767);
  });

  it("wraps 16-bit overflow upward and downward", () => {
    const up = stepOk(stateFor(words("D=D+1"), { regA: 0, regD: WORD, cell: 0 }));
    expect(up.registerD).toBe(0);
    const down = stepOk(stateFor(words("D=D-1"), blank));
    expect(down.registerD).toBe(WORD);
    const sign = stepOk(stateFor(words("D=D+A"), { regA: MAX_POSITIVE, regD: 1, cell: 0 }));
    expect(sign.registerD).toBe(SIGN);
  });

  it("writes M at the address held in A before A changes", () => {
    const state = stepOk(stateFor(words("AM=A+1"), { regA: 2, regD: 0, cell: 0 }));
    expect(state.registerA).toBe(3);
    expect(state.ram.read(2)).toBe(3);
    expect(state.ram.read(3)).toBe(0);
  });
});

describe("hack step: errors and purity", () => {
  it("returns an error when the PC is outside the ROM", () => {
    const state = { ...stateFor(words("D=1"), blank), pc: 1 };
    expect(hackIsa.step(state)).toEqual({
      ok: false,
      error: { type: "PcOutOfRom", pc: 1, romSize: 1 },
    });
  });

  it("returns an error for a word outside 16 bits", () => {
    for (const word of [-1, 65_536, 1.5]) {
      const state = stateFor([word], blank);
      expect(hackIsa.step(state)).toEqual({ ok: false, error: { type: "WordOutOfRange", word } });
    }
  });

  it("returns an error for a C-instruction with an unknown comp or prefix", () => {
    for (const word of [65_535, 49_152]) {
      const state = stateFor([word], blank);
      expect(hackIsa.step(state)).toEqual({
        ok: false,
        error: { type: "InvalidInstruction", word },
      });
    }
  });

  it("returns an error when M uses an address outside the RAM", () => {
    const read = { ...stateFor(words("D=M"), blank), registerA: 20 };
    expect(hackIsa.step(read)).toEqual({
      ok: false,
      error: { type: "AddressOutOfRange", address: 20, size: RAM_SIZE },
    });
    const write = { ...stateFor(words("M=D"), blank), registerA: RAM_SIZE };
    expect(hackIsa.step(write).ok).toBe(false);
    const noMemory = { ...stateFor(words("D=A"), blank), registerA: 20 };
    expect(hackIsa.step(noMemory).ok).toBe(true);
  });

  it("does not change the input state", () => {
    const state = deepFreeze(stateFor(words("AMD=M+1;JMP"), { regA: 3, regD: 4, cell: 5 }));
    const after = stepOk(state);
    expect(after).not.toBe(state);
    expect(state.registerA).toBe(3);
    expect(state.registerD).toBe(4);
    expect(state.ram.read(3)).toBe(5);
    expect(after.ram.read(3)).toBe(6);
  });
});

const run = (
  start: HackState,
  haltPc: number,
  limit: number,
): { readonly state: HackState; readonly steps: number } => {
  let state = start;
  let steps = 0;
  while (state.pc !== haltPc && steps < limit) {
    state = stepOk(state);
    steps += 1;
  }
  return { state, steps };
};

const SUM_HALT_PC = 22;
const SUM_STEP_LIMIT = 2000;
const MAX_HALT_PC = 14;
const MAX_STEP_LIMIT = 50;
const RAM_WORDS = 32;

const programState = (rom: readonly number[], ram: readonly number[]): HackState => ({
  registerA: 0,
  registerD: 0,
  pc: 0,
  ram: createHackRam(RAM_WORDS, ram),
  rom,
});

describe("hack step: own programs", () => {
  it("sums 1 to 100 into R1", () => {
    const { state, steps } = run(programState(words(SUM_PROGRAM), []), SUM_HALT_PC, SUM_STEP_LIMIT);
    expect(state.pc).toBe(SUM_HALT_PC);
    expect(steps).toBeLessThan(SUM_STEP_LIMIT);
    expect(state.ram.read(1)).toBe(5050);
    expect(state.ram.read(16)).toBe(101);
  });

  it("does not reach the end of the sum program with a small step limit", () => {
    const { state, steps } = run(programState(words(SUM_PROGRAM), []), SUM_HALT_PC, 100);
    expect(steps).toBe(100);
    expect(state.pc).not.toBe(SUM_HALT_PC);
  });

  it.each([
    [3, 9, 9],
    [9, 3, 9],
    [7, 7, 7],
    [0, 1, 1],
  ])("finds max(%i, %i) = %i in R2", (first, second, expected) => {
    const { state } = run(
      programState(words(MAX_PROGRAM), [first, second]),
      MAX_HALT_PC,
      MAX_STEP_LIMIT,
    );
    expect(state.pc).toBe(MAX_HALT_PC);
    expect(state.ram.read(2)).toBe(expected);
  });
});

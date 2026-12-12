import type { Isa, RegisterSpec } from "../isa";
import { assembleHack } from "./assembler";
import { disassembleHack } from "./disassembler";
import { stepHack } from "./emulator";
import type { HackState } from "./emulator";
import { createHackRam } from "./memory";
import { WORD_WIDTH } from "./tables";

const PROBE_A = "A";
const PROBE_D = "D";

const REGISTERS: readonly RegisterSpec[] = [
  { name: "A", width: WORD_WIDTH },
  { name: "D", width: WORD_WIDTH },
];

const RAM_SIZE = 16_384;

export const hackIsa: Isa<HackState> = {
  name: "Hack",
  wordWidth: WORD_WIDTH,
  registers: REGISTERS,
  probeNames: ["A", "D", "PC"],
  assemble: assembleHack,
  initialState: (program) => ({
    registerA: 0,
    registerD: 0,
    pc: 0,
    ram: createHackRam(RAM_SIZE),
    rom: program,
  }),
  probeValues: (state) => ({
    [PROBE_A]: state.registerA,
    [PROBE_D]: state.registerD,
    PC: state.pc,
  }),
  nextWord: (state) => state.rom[state.pc],
  step: stepHack,
  disassemble: disassembleHack,
};

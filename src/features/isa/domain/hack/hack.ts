import type { Isa, RegisterSpec } from "../isa";
import { assembleHack } from "./assembler";
import { disassembleHack } from "./disassembler";
import { stepHack } from "./emulator";
import type { HackState } from "./emulator";
import { WORD_WIDTH } from "./tables";

const REGISTERS: readonly RegisterSpec[] = [
  { name: "A", width: WORD_WIDTH },
  { name: "D", width: WORD_WIDTH },
];

export const hackIsa: Isa<HackState> = {
  name: "Hack",
  wordWidth: WORD_WIDTH,
  registers: REGISTERS,
  probeNames: ["A", "D", "PC"],
  assemble: assembleHack,
  step: stepHack,
  disassemble: disassembleHack,
};

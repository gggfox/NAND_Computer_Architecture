import { err } from "~/shared/result";

import type { Isa, RegisterSpec } from "../isa";
import { assembleHack } from "./assembler";
import { disassembleHack } from "./disassembler";
import { WORD_WIDTH } from "./tables";

export interface HackState {
  readonly registerA: number;
  readonly registerD: number;
  readonly pc: number;
}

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
  step: () => err({ type: "NotImplemented" }),
  disassemble: disassembleHack,
};

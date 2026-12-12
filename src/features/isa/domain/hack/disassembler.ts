import { err, ok } from "~/shared/result";
import type { Result } from "~/shared/result";

import type { DisassembleError } from "../isa";
import {
  BINARY_RADIX,
  C_INSTRUCTION_PREFIX,
  COMP_FROM_BITS,
  DEST_FROM_BITS,
  JUMP_FROM_BITS,
  WORD_WIDTH,
} from "./tables";

const MAX_WORD = (1 << WORD_WIDTH) - 1;
const PREFIX_END = 3;
const COMP_END = 10;
const DEST_END = 13;

const decodeC = (bits: string): string | undefined => {
  const comp = COMP_FROM_BITS.get(bits.slice(PREFIX_END, COMP_END));
  const dest = DEST_FROM_BITS.get(bits.slice(COMP_END, DEST_END));
  const jump = JUMP_FROM_BITS.get(bits.slice(DEST_END));
  if (!bits.startsWith(C_INSTRUCTION_PREFIX) || comp === undefined) {
    return undefined;
  }
  if (dest === undefined || jump === undefined) {
    return undefined;
  }
  return `${dest === "" ? "" : `${dest}=`}${comp}${jump === "" ? "" : `;${jump}`}`;
};

export const disassembleHack = (word: number): Result<string, DisassembleError> => {
  if (!Number.isInteger(word) || word < 0 || word > MAX_WORD) {
    return err({ type: "WordOutOfRange", word });
  }
  const bits = word.toString(BINARY_RADIX).padStart(WORD_WIDTH, "0");
  if (bits.startsWith("0")) {
    return ok(`@${word}`);
  }
  const text = decodeC(bits);
  return text === undefined ? err({ type: "InvalidInstruction", word }) : ok(text);
};

const COMP_ENTRIES: readonly (readonly [string, string])[] = [
  ["0", "0101010"],
  ["1", "0111111"],
  ["-1", "0111010"],
  ["D", "0001100"],
  ["A", "0110000"],
  ["!D", "0001101"],
  ["!A", "0110001"],
  ["-D", "0001111"],
  ["-A", "0110011"],
  ["D+1", "0011111"],
  ["A+1", "0110111"],
  ["D-1", "0001110"],
  ["A-1", "0110010"],
  ["D+A", "0000010"],
  ["D-A", "0010011"],
  ["A-D", "0000111"],
  ["D&A", "0000000"],
  ["D|A", "0010101"],
  ["M", "1110000"],
  ["!M", "1110001"],
  ["-M", "1110011"],
  ["M+1", "1110111"],
  ["M-1", "1110010"],
  ["D+M", "1000010"],
  ["D-M", "1010011"],
  ["M-D", "1000111"],
  ["D&M", "1000000"],
  ["D|M", "1010101"],
];

const DEST_ENTRIES: readonly (readonly [string, string])[] = [
  ["M", "001"],
  ["D", "010"],
  ["MD", "011"],
  ["A", "100"],
  ["AM", "101"],
  ["AD", "110"],
  ["AMD", "111"],
];

const JUMP_ENTRIES: readonly (readonly [string, string])[] = [
  ["JGT", "001"],
  ["JEQ", "010"],
  ["JGE", "011"],
  ["JLT", "100"],
  ["JNE", "101"],
  ["JLE", "110"],
  ["JMP", "111"],
];

export const NULL_BITS = "000";

const invert = (
  entries: readonly (readonly [string, string])[],
): readonly (readonly [string, string])[] =>
  entries.map(([text, bits]): readonly [string, string] => [bits, text]);

export const COMP_FROM_TEXT: ReadonlyMap<string, string> = new Map(COMP_ENTRIES);
export const DEST_FROM_TEXT: ReadonlyMap<string, string> = new Map(DEST_ENTRIES);
export const JUMP_FROM_TEXT: ReadonlyMap<string, string> = new Map(JUMP_ENTRIES);
export const COMP_FROM_BITS: ReadonlyMap<string, string> = new Map(invert(COMP_ENTRIES));
export const DEST_FROM_BITS: ReadonlyMap<string, string> = new Map([
  [NULL_BITS, ""],
  ...invert(DEST_ENTRIES),
]);
export const JUMP_FROM_BITS: ReadonlyMap<string, string> = new Map([
  [NULL_BITS, ""],
  ...invert(JUMP_ENTRIES),
]);

const SCREEN_ADDRESS = 16_384;
const KBD_ADDRESS = 24_576;
const REGISTER_COUNT = 16;

const NAMED_SYMBOLS: Readonly<Record<string, number>> = {
  SP: 0,
  LCL: 1,
  ARG: 2,
  THIS: 3,
  THAT: 4,
  SCREEN: SCREEN_ADDRESS,
  KBD: KBD_ADDRESS,
};

export const PREDEFINED_SYMBOLS: ReadonlyMap<string, number> = new Map([
  ...Object.entries(NAMED_SYMBOLS),
  ...Array.from({ length: REGISTER_COUNT }, (_unused, index): [string, number] => [
    `R${index}`,
    index,
  ]),
]);

export const FIRST_VARIABLE_ADDRESS = 16;
export const MAX_A_VALUE = 32_767;
export const ROM_SIZE = 32_768;
export const WORD_WIDTH = 16;
export const C_INSTRUCTION_PREFIX = "111";
export const BINARY_RADIX = 2;

import type { Isa } from "~/features/isa";

/** The most lines that the list shows, so a large ROM cannot freeze the panel. */
export const MAX_LINES = 1024;

export interface DisassemblyLine {
  readonly address: number;
  readonly word: number;
  /** The instruction text; undefined when the word is not a valid instruction. */
  readonly text: string | undefined;
}

export interface RomWord {
  readonly address: number;
  readonly value: number;
}

export interface Disassembly {
  readonly lines: readonly DisassemblyLine[];
  /** True when the ROM has more words than the list shows. */
  readonly truncated: boolean;
}

/** One line for each address from 0 to the last word that is not 0, up to `MAX_LINES`. */
export const disassembleRom = (
  isa: Readonly<Pick<Isa<unknown>, "disassemble">>,
  words: readonly RomWord[],
): Disassembly => {
  const values = new Map(words.map(({ address, value }) => [address, value]));
  const length = words.reduce(
    (end, { address, value }) => (value === 0 ? end : Math.max(end, address + 1)),
    0,
  );
  const shown = Math.min(length, MAX_LINES);
  const lines = Array.from({ length: shown }, (_unused, address): DisassemblyLine => {
    const word = values.get(address) ?? 0;
    const text = isa.disassemble(word);
    return { address, word, text: text.ok ? text.value : undefined };
  });
  return { lines, truncated: length > shown };
};

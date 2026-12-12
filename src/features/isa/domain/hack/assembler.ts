import { err, ok } from "~/shared/result";
import type { Result } from "~/shared/result";

import type { AssembleError, ProgramImage } from "../isa";
import {
  BINARY_RADIX,
  C_INSTRUCTION_PREFIX,
  COMP_FROM_TEXT,
  DEST_FROM_TEXT,
  FIRST_VARIABLE_ADDRESS,
  JUMP_FROM_TEXT,
  MAX_A_VALUE,
  NULL_BITS,
  PREDEFINED_SYMBOLS,
  ROM_SIZE,
} from "./tables";

interface SourceLine {
  readonly line: number;
  readonly text: string;
}

type Resolver = (symbol: string) => number;

const SYMBOL_PATTERN = /^[A-Za-z_.$:][\w.$:]*$/u;
const NUMBER_PATTERN = /^\d+$/u;
const LABEL_PATTERN = /^\((?<name>.*)\)$/u;

const cleanLines = (source: string): readonly SourceLine[] =>
  source
    .split(/\r?\n/u)
    .map((raw, index): SourceLine => {
      const comment = raw.indexOf("//");
      const code = comment === -1 ? raw : raw.slice(0, comment);
      return { line: index + 1, text: code.replaceAll(/\s/gu, "") };
    })
    .filter((entry) => entry.text !== "");

const isLabel = (entry: SourceLine): boolean => entry.text.startsWith("(");

const labelName = (text: string): string | undefined => LABEL_PATTERN.exec(text)?.groups?.["name"];

const parseLabel = (entry: SourceLine): Result<string, AssembleError> => {
  const label = labelName(entry.text);
  if (label === undefined) {
    return err({ type: "InvalidSyntax", line: entry.line, text: entry.text });
  }
  return SYMBOL_PATTERN.test(label)
    ? ok(label)
    : err({ type: "InvalidSymbol", line: entry.line, symbol: label });
};

const firstLabelError = (lines: readonly SourceLine[]): AssembleError | undefined => {
  const seen = new Map<string, number>();
  for (const entry of lines.filter((line) => isLabel(line))) {
    const label = parseLabel(entry);
    if (!label.ok) {
      return label.error;
    }
    const firstLine =
      seen.get(label.value) ?? (PREDEFINED_SYMBOLS.has(label.value) ? 0 : undefined);
    if (firstLine !== undefined) {
      return { type: "DuplicateLabel", line: entry.line, label: label.value, firstLine };
    }
    seen.set(label.value, entry.line);
  }
  return undefined;
};

const symbolTable = (lines: readonly SourceLine[]): readonly (readonly [string, number])[] => {
  const symbols = new Map(PREDEFINED_SYMBOLS);
  let address = 0;
  for (const entry of lines) {
    const label = labelName(entry.text);
    if (label === undefined) {
      address += 1;
    } else {
      symbols.set(label, address);
    }
  }
  return [...symbols];
};

const createResolver = (known: readonly (readonly [string, number])[]): Resolver => {
  const symbols = new Map(known);
  let nextVariable = FIRST_VARIABLE_ADDRESS;
  return (symbol) => {
    const existing = symbols.get(symbol);
    if (existing !== undefined) {
      return existing;
    }
    const address = nextVariable;
    nextVariable += 1;
    symbols.set(symbol, address);
    return address;
  };
};

const encodeA = (entry: SourceLine, resolve: Resolver): Result<number, AssembleError> => {
  const operand = entry.text.slice(1);
  if (NUMBER_PATTERN.test(operand)) {
    const value = Number(operand);
    return value > MAX_A_VALUE
      ? err({ type: "ValueOutOfRange", line: entry.line, value })
      : ok(value);
  }
  return SYMBOL_PATTERN.test(operand)
    ? ok(resolve(operand))
    : err({ type: "InvalidSymbol", line: entry.line, symbol: operand });
};

const splitOnce = (text: string, separator: string): readonly [string, string | undefined] => {
  const index = text.indexOf(separator);
  return index === -1 ? [text, undefined] : [text.slice(0, index), text.slice(index + 1)];
};

interface CParts {
  readonly dest: string | undefined;
  readonly comp: string;
  readonly jump: string | undefined;
}

const splitC = (text: string): CParts => {
  const [beforeEquals, afterEquals] = splitOnce(text, "=");
  const [comp, jump] = splitOnce(afterEquals ?? text, ";");
  return { dest: afterEquals === undefined ? undefined : beforeEquals, comp, jump };
};

const destBitsOf = (dest: string | undefined): string | undefined =>
  dest === undefined ? NULL_BITS : DEST_FROM_TEXT.get(dest);

const jumpBitsOf = (jump: string | undefined): string | undefined =>
  jump === undefined ? NULL_BITS : JUMP_FROM_TEXT.get(jump);

const destAndJumpBits = (line: number, parts: CParts): Result<string, AssembleError> => {
  const dest = destBitsOf(parts.dest);
  const jump = jumpBitsOf(parts.jump);
  if (dest === undefined) {
    return err({ type: "BadDest", line, dest: parts.dest ?? "" });
  }
  if (jump === undefined) {
    return err({ type: "BadJump", line, jump: parts.jump ?? "" });
  }
  return ok(`${dest}${jump}`);
};

const encodeC = (entry: SourceLine): Result<number, AssembleError> => {
  const parts = splitC(entry.text);
  const compBits = COMP_FROM_TEXT.get(parts.comp);
  const rest = destAndJumpBits(entry.line, parts);
  if (!rest.ok) {
    return rest;
  }
  if (compBits === undefined) {
    return err({ type: "BadComp", line: entry.line, comp: parts.comp });
  }
  return ok(Number.parseInt(`${C_INSTRUCTION_PREFIX}${compBits}${rest.value}`, BINARY_RADIX));
};

const encodeAll = (
  code: readonly SourceLine[],
  resolve: Resolver,
): Result<ProgramImage, AssembleError> => {
  const words: number[] = [];
  for (const entry of code) {
    const word = entry.text.startsWith("@") ? encodeA(entry, resolve) : encodeC(entry);
    if (!word.ok) {
      return word;
    }
    words.push(word.value);
  }
  return ok(words);
};

const encodeProgram = (
  lines: readonly SourceLine[],
  code: readonly SourceLine[],
): Result<ProgramImage, AssembleError> => {
  const last = code.at(-1);
  if (last !== undefined && code.length > ROM_SIZE) {
    return err({ type: "ProgramTooLarge", line: last.line, limit: ROM_SIZE });
  }
  return encodeAll(code, createResolver(symbolTable(lines)));
};

export const assembleHack = (source: string): Result<ProgramImage, AssembleError> => {
  const lines = cleanLines(source);
  const labelError = firstLabelError(lines);
  return labelError === undefined
    ? encodeProgram(
        lines,
        lines.filter((entry) => !isLabel(entry)),
      )
    : err(labelError);
};

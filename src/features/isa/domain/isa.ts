import type { Result } from "~/shared/result";

export interface RegisterSpec {
  readonly name: string;
  readonly width: number;
}

export type ProgramImage = readonly number[];

export type AssembleError =
  | { readonly type: "InvalidSyntax"; readonly line: number; readonly text: string }
  | { readonly type: "InvalidSymbol"; readonly line: number; readonly symbol: string }
  | {
      readonly type: "DuplicateLabel";
      readonly line: number;
      readonly label: string;
      readonly firstLine: number;
    }
  | { readonly type: "ValueOutOfRange"; readonly line: number; readonly value: number }
  | { readonly type: "BadDest"; readonly line: number; readonly dest: string }
  | { readonly type: "BadComp"; readonly line: number; readonly comp: string }
  | { readonly type: "BadJump"; readonly line: number; readonly jump: string }
  | { readonly type: "ProgramTooLarge"; readonly line: number; readonly limit: number };

export type DisassembleError =
  | { readonly type: "WordOutOfRange"; readonly word: number }
  | { readonly type: "InvalidInstruction"; readonly word: number };

export type StepError =
  | { readonly type: "PcOutOfRom"; readonly pc: number; readonly romSize: number }
  | { readonly type: "InvalidInstruction"; readonly word: number }
  | { readonly type: "WordOutOfRange"; readonly word: number }
  | { readonly type: "AddressOutOfRange"; readonly address: number; readonly size: number };

export type ProbeValues = Readonly<Record<string, number>>;

export interface Isa<State> {
  readonly name: string;
  readonly wordWidth: number;
  readonly registers: readonly RegisterSpec[];
  readonly probeNames: readonly string[];
  readonly assemble: (text: string) => Result<ProgramImage, AssembleError>;
  readonly initialState: (program: ProgramImage) => State;
  readonly probeValues: (state: State) => ProbeValues;
  readonly nextWord: (state: State) => number | undefined;
  readonly step: (state: State) => Result<State, StepError>;
  readonly disassemble: (word: number) => Result<string, DisassembleError>;
}

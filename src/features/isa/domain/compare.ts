import { andThen, err, ok } from "~/shared/result";
import type { Result } from "~/shared/result";

import type { DisassembleError, Isa, ProbeValues, ProgramImage, StepError } from "./isa";

export interface CpuRunnerError {
  readonly type: "InstructionNotFinished";
}

export interface CpuRunner {
  readonly probeNames: readonly string[];
  readonly runInstruction: () => Result<ProbeValues, CpuRunnerError>;
}

export interface Difference {
  readonly instruction: number;
  readonly disassembly: string;
  readonly probe: string;
  readonly actual: number;
  readonly expected: number;
}

export type CompareOutcome =
  | { readonly type: "Same"; readonly instructions: number }
  | { readonly type: "Differs"; readonly difference: Difference };

export type CompareError =
  | { readonly type: "MissingProbe"; readonly probe: string }
  | { readonly type: "RunnerFailed"; readonly instruction: number; readonly cause: CpuRunnerError }
  | { readonly type: "EmulatorFailed"; readonly instruction: number; readonly cause: StepError }
  | {
      readonly type: "DisassembleFailed";
      readonly instruction: number;
      readonly cause: DisassembleError;
    };

export interface CompareRequest {
  readonly program: ProgramImage;
  readonly runner: CpuRunner;
  readonly maxInstructions: number;
}

type Mismatch = Pick<Difference, "actual" | "expected" | "probe">;

type Finished =
  | { readonly type: "Ended" }
  | { readonly type: "Differs"; readonly difference: Difference };

type InstructionResult<State> = Finished | { readonly type: "Continue"; readonly state: State };

type Fetched = { readonly type: "End" } | { readonly type: "Word"; readonly text: string };

interface Context<State> {
  readonly isa: Isa<State>;
  readonly runner: CpuRunner;
  readonly maxInstructions: number;
}

interface Observed<State> {
  readonly actual: ProbeValues;
  readonly next: State;
}

const mismatchOf = (probe: string, actual: ProbeValues, expected: ProbeValues): Mismatch[] => {
  const actualValue = actual[probe];
  const expectedValue = expected[probe];
  return actualValue === undefined || expectedValue === undefined || actualValue === expectedValue
    ? []
    : [{ probe, actual: actualValue, expected: expectedValue }];
};

const firstMismatch = (
  names: readonly string[],
  actual: ProbeValues,
  expected: ProbeValues,
): Mismatch | undefined => names.flatMap((probe) => mismatchOf(probe, actual, expected))[0];

const fetchNext = <State>(
  isa: Isa<State>,
  state: State,
  instruction: number,
): Result<Fetched, CompareError> => {
  const word = isa.nextWord(state);
  if (word === undefined) {
    return ok({ type: "End" });
  }
  const text = isa.disassemble(word);
  return text.ok
    ? ok({ type: "Word", text: text.value })
    : err({ type: "DisassembleFailed", instruction, cause: text.error });
};

const observe = <State>(
  context: Context<State>,
  state: State,
  instruction: number,
): Result<Observed<State>, CompareError> => {
  const actual = context.runner.runInstruction();
  if (!actual.ok) {
    return err({ type: "RunnerFailed", instruction, cause: actual.error });
  }
  const next = context.isa.step(state);
  return next.ok
    ? ok({ actual: actual.value, next: next.value })
    : err({ type: "EmulatorFailed", instruction, cause: next.error });
};

const judge = <State>(
  isa: Isa<State>,
  observed: Observed<State>,
  shown: { readonly instruction: number; readonly text: string },
): Result<InstructionResult<State>, CompareError> => {
  const missing = isa.probeNames.find((name) => observed.actual[name] === undefined);
  if (missing !== undefined) {
    return err({ type: "MissingProbe", probe: missing });
  }
  const mismatch = firstMismatch(isa.probeNames, observed.actual, isa.probeValues(observed.next));
  return ok(
    mismatch === undefined
      ? { type: "Continue", state: observed.next }
      : {
          type: "Differs",
          difference: { instruction: shown.instruction, disassembly: shown.text, ...mismatch },
        },
  );
};

const runInstruction = <State>(
  context: Context<State>,
  state: State,
  instruction: number,
): Result<InstructionResult<State>, CompareError> =>
  andThen(fetchNext(context.isa, state, instruction), (fetched) =>
    fetched.type === "End"
      ? ok({ type: "Ended" })
      : andThen(observe(context, state, instruction), (observed) =>
          judge(context.isa, observed, { instruction, text: fetched.text }),
        ),
  );

const toOutcome = (finished: Finished, instruction: number): CompareOutcome =>
  finished.type === "Ended" ? { type: "Same", instructions: instruction - 1 } : finished;

const runLoop = <State>(
  context: Context<State>,
  initial: State,
): Result<CompareOutcome, CompareError> => {
  let state = initial;
  for (let instruction = 1; instruction <= context.maxInstructions; instruction += 1) {
    const step = runInstruction(context, state, instruction);
    if (!step.ok) {
      return step;
    }
    if (step.value.type !== "Continue") {
      return ok(toOutcome(step.value, instruction));
    }
    ({ state } = step.value);
  }
  return ok({ type: "Same", instructions: context.maxInstructions });
};

const startState = <State>(
  isa: Isa<State>,
  request: CompareRequest,
): Result<State, CompareError> => {
  const missing = isa.probeNames.find((name) => !request.runner.probeNames.includes(name));
  return missing === undefined
    ? ok(isa.initialState(request.program))
    : err({ type: "MissingProbe", probe: missing });
};

export const compareRun = <State>(
  isa: Isa<State>,
  request: CompareRequest,
): Result<CompareOutcome, CompareError> =>
  andThen(startState(isa, request), (initial) =>
    runLoop({ isa, runner: request.runner, maxInstructions: request.maxInstructions }, initial),
  );

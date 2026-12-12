import { packInputs, probeRunOf, simulationErrorMessage } from "~/features/circuit-editor";
import type { NetlistSourceError, ProbeRun } from "~/features/circuit-editor";
import type {
  AssembleError,
  CompareError,
  CompareOutcome,
  CpuRunner,
  ProgramImage,
} from "~/features/isa";
import { compareErrorMessage, compareMessage } from "~/features/isa";
import type { Project } from "~/features/projects";
import { compileNetlist, createEngine } from "~/features/simulation";
import type { CompileError, Engine, Netlist } from "~/features/simulation";
import { m } from "~/i18n/paraglide/messages";
import type { ChipId, PinId } from "~/shared/ids";
import { andThen, err, ok } from "~/shared/result";
import type { Result } from "~/shared/result";

import type { ComparableIsa } from "./compare-isa";
import { createEngineRunner } from "./engine-runner";

const MAX_INSTRUCTIONS = 256;

type RunError =
  | { readonly type: "AssembleFailed"; readonly cause: AssembleError }
  | { readonly type: "CircuitFailed"; readonly cause: NetlistSourceError }
  | { readonly type: "NoRom" }
  | { readonly type: "CompileFailed"; readonly cause: CompileError }
  | { readonly type: "CompareFailed"; readonly cause: CompareError };

export interface CompareInput {
  readonly project: Project;
  readonly chipId: ChipId;
  readonly inputs: ReadonlyMap<PinId, number>;
  readonly isa: ComparableIsa;
  readonly text: string;
}

const withProgram = (run: ProbeRun, image: ProgramImage): ProbeRun["source"] | undefined => {
  const memories = run.source.memories ?? [];
  const index = memories.findIndex((memory) => memory.spec.kind === "rom");
  const rom = memories[index];
  if (rom === undefined) {
    return undefined;
  }
  const words = image.flatMap((value, address) => (value === 0 ? [] : [{ address, value }]));
  return { ...run.source, memories: memories.with(index, { ...rom, words }) };
};

const loadEngine = (input: CompareInput, run: ProbeRun, netlist: Netlist): Engine => {
  const engine = createEngine(netlist, input.project.seed);
  for (const [index, value] of packInputs(run.layout, input.inputs).entries()) {
    engine.setInput(index, value);
  }
  return engine;
};

const runnerOf = (
  input: CompareInput,
  run: ProbeRun,
  image: ProgramImage,
): Result<CpuRunner, RunError> => {
  const source = withProgram(run, image);
  if (source === undefined) {
    return err({ type: "NoRom" });
  }
  const netlist = compileNetlist(source);
  return netlist.ok
    ? ok(
        createEngineRunner({
          engine: loadEngine(input, run, netlist.value),
          outputCount: source.outputs.length,
          names: run.names,
          read: run.read,
        }),
      )
    : err({ type: "CompileFailed", cause: netlist.error });
};

export const runCompare = (input: CompareInput): RunResult => {
  const image = input.isa.assemble(input.text);
  if (!image.ok) {
    return err({ type: "AssembleFailed", cause: image.error });
  }
  const run = probeRunOf(input.project, input.chipId);
  if (!run.ok) {
    return err({ type: "CircuitFailed", cause: run.error });
  }
  return andThen(runnerOf(input, run.value, image.value), (runner) => {
    const outcome = input.isa.compare({
      program: image.value,
      runner,
      maxInstructions: MAX_INSTRUCTIONS,
    });
    return outcome.ok ? outcome : err({ type: "CompareFailed", cause: outcome.error });
  });
};

export type RunResult = Result<CompareOutcome, RunError>;

export const runMessage = (result: RunResult): string => {
  if (result.ok) {
    return compareMessage(result.value);
  }
  const { error } = result;
  if (error.type === "AssembleFailed") {
    return m.compare_assemble_failed({ line: error.cause.line });
  }
  if (error.type === "NoRom") {
    return m.compare_no_rom();
  }
  return error.type === "CompareFailed"
    ? compareErrorMessage(error.cause)
    : simulationErrorMessage(error.cause);
};

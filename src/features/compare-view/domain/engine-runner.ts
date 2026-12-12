import type { CpuRunner, ProbeValues } from "~/features/isa";
import type { Engine } from "~/features/simulation";
import { err, ok } from "~/shared/result";

const SETTLE_TICKS = 1000;

const MAX_HALF_CYCLES = 8;

const PC_PROBE = "PC";

export interface EngineRunnerSource {
  readonly engine: Engine;
  readonly outputCount: number;
  readonly names: readonly string[];
  readonly read: (bits: readonly (0 | 1)[]) => ReadonlyMap<string, number>;
}

const readProbes = ({ engine, outputCount, read }: EngineRunnerSource): ProbeValues => {
  const bits = Array.from({ length: outputCount }, (_unused, index) => engine.readOutput(index));
  return Object.fromEntries(read(bits));
};

export const createEngineRunner = (source: EngineRunnerSource): CpuRunner => {
  const { engine, names } = source;
  engine.runUntilStable(SETTLE_TICKS);
  let lastPc = readProbes(source)[PC_PROBE];
  let clock: 0 | 1 = 0;
  return {
    probeNames: names,
    runInstruction: () => {
      for (let half = 0; half < MAX_HALF_CYCLES; half += 1) {
        clock = clock === 0 ? 1 : 0;
        engine.setClock(clock);
        engine.runUntilStable(SETTLE_TICKS);
        const values = readProbes(source);
        const pc = values[PC_PROBE];
        if (pc !== undefined && pc !== lastPc) {
          lastPc = pc;
          return ok(values);
        }
      }
      return err({ type: "InstructionNotFinished" });
    },
  };
};

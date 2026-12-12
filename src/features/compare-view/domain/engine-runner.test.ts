import { describe, expect, it } from "vitest";

import { compileNetlist, createEngine } from "~/features/simulation";
import type { NetlistSource } from "~/features/simulation";

import { createEngineRunner } from "./engine-runner";

const SOURCE: NetlistSource = { inputCount: 0, nands: [], outputs: [{ kind: "clock" }] };

const engineOf = () => {
  const netlist = compileNetlist(SOURCE);
  return netlist.ok ? createEngine(netlist.value, 1) : expect.unreachable();
};

const sourceOf = (names: readonly string[]) => ({
  engine: engineOf(),
  outputCount: 1,
  names,
  read: (bits: readonly (0 | 1)[]) => new Map(names.map((name) => [name, bits[0] ?? 0])),
});

describe("createEngineRunner", () => {
  it("lists the probe names it was given", () => {
    expect(createEngineRunner(sourceOf(["PC"])).probeNames).toEqual(["PC"]);
  });

  it("finishes an instruction when PC changes and reads every probe then", () => {
    const runner = createEngineRunner(sourceOf(["PC", "ACC"]));
    expect(runner.runInstruction()).toEqual({ ok: true, value: { PC: 1, ACC: 1 } });
    expect(runner.runInstruction()).toEqual({ ok: true, value: { PC: 0, ACC: 0 } });
  });

  it("fails after the half-cycle limit when PC never changes", () => {
    const runner = createEngineRunner({ ...sourceOf(["PC"]), read: () => new Map([["PC", 5]]) });
    expect(runner.runInstruction()).toEqual({
      ok: false,
      error: { type: "InstructionNotFinished" },
    });
  });

  it("fails when no PC probe is read", () => {
    const runner = createEngineRunner({ ...sourceOf([]), read: () => new Map() });
    expect(runner.runInstruction().ok).toBe(false);
  });
});

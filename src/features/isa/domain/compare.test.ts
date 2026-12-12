import { describe, expect, it } from "vitest";

import { compareRun } from "./compare";
import type { CpuRunner } from "./compare";
import { compareErrorMessage, compareMessage } from "./compare-message";
import { hackIsa } from "./hack/hack";
import { createHackCpu } from "./hack/hack-cpu.fixtures";
import { words } from "./hack/hack.fixtures";

const ADD_PROGRAM = `
@2
D=A
@3
D=D+A
@0
M=D
`;

const MAX = 50;

const request = (image: readonly number[], runner: CpuRunner, maxInstructions = MAX) => ({
  program: image,
  runner,
  maxInstructions,
});

describe("compareRun", () => {
  it("finds no difference for the good CPU on the Add program", () => {
    const image = words(ADD_PROGRAM);
    const result = compareRun(hackIsa, request(image, createHackCpu(image)));
    expect(result).toEqual({ ok: true, value: { type: "Same", instructions: 6 } });
  });

  it("reports the first difference of the broken CPU", () => {
    const image = words(ADD_PROGRAM);
    const result = compareRun(hackIsa, request(image, createHackCpu(image, { broken: true })));
    expect(result).toEqual({
      ok: true,
      value: {
        type: "Differs",
        difference: { instruction: 4, disassembly: "D=D+A", probe: "D", actual: 3, expected: 5 },
      },
    });
  });

  it("stops at the instruction limit", () => {
    const image = words("(LOOP)\n@LOOP\n0;JMP");
    const result = compareRun(hackIsa, request(image, createHackCpu(image), 7));
    expect(result).toEqual({ ok: true, value: { type: "Same", instructions: 7 } });
  });
});

describe("compareRun errors", () => {
  it("names the missing probe and does not start", () => {
    const image = words(ADD_PROGRAM);
    let started = false;
    const runner: CpuRunner = {
      probeNames: ["A", "PC"],
      runInstruction: () => {
        started = true;
        return { ok: true, value: {} };
      },
    };
    const result = compareRun(hackIsa, request(image, runner));
    expect(result).toEqual({ ok: false, error: { type: "MissingProbe", probe: "D" } });
    expect(started).toBe(false);
  });

  it("returns the runner error with the instruction number", () => {
    const image = words(ADD_PROGRAM);
    const runner: CpuRunner = {
      probeNames: ["A", "D", "PC"],
      runInstruction: () => ({ ok: false, error: { type: "InstructionNotFinished" } }),
    };
    expect(compareRun(hackIsa, request(image, runner))).toEqual({
      ok: false,
      error: {
        type: "RunnerFailed",
        instruction: 1,
        cause: { type: "InstructionNotFinished" },
      },
    });
  });

  it("returns an error when a word is invalid", () => {
    const result = compareRun(hackIsa, request([0x80_00], createHackCpu([0x80_00])));
    expect(result).toMatchObject({
      ok: false,
      error: { type: "DisassembleFailed", instruction: 1 },
    });
  });
});

describe("compare messages", () => {
  const image = words(ADD_PROGRAM);
  const broken = compareRun(hackIsa, request(image, createHackCpu(image, { broken: true })));

  it("builds the first-difference message in English", () => {
    expect(broken.ok && compareMessage(broken.value)).toBe(
      "Your CPU differs at instruction 4 (`D=D+A`): D = 3, expected 5.",
    );
    expect(compareErrorMessage({ type: "MissingProbe", probe: "PC" })).toContain("PC");
  });

  it("builds the first-difference message in Spanish", () => {
    expect(broken.ok && compareMessage(broken.value, { locale: "es" })).toBe(
      "Tu CPU difiere en la instrucción 4 (`D=D+A`): D = 3, se esperaba 5.",
    );
    expect(compareErrorMessage({ type: "MissingProbe", probe: "PC" })).toContain("PC");
  });
});

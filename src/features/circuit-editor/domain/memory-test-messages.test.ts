import { describe, expect, it } from "vitest";

import { memoryTestFailureMessage } from "./memory-test-messages";

describe("memoryTestFailureMessage", () => {
  it("names the first failing step with address, expected and actual word", () => {
    expect(
      memoryTestFailureMessage({
        type: "Mismatch",
        phase: "read",
        address: 3,
        expected: 100,
        actual: 7,
      }),
    ).toBe("Step read back, address 3: expected 100, got 7.");
  });

  it("names the step that did not settle", () => {
    expect(memoryTestFailureMessage({ type: "Unstable", phase: "no-load", address: 2 })).toBe(
      "The chip did not settle at step write without load, address 2.",
    );
  });

  it("names missing pins and wrong widths", () => {
    expect(memoryTestFailureMessage({ type: "MissingPins", missing: ["in", "out"] })).toBe(
      "The chip has no pin named: in, out.",
    );
    expect(memoryTestFailureMessage({ type: "WrongWidth", pin: "load", expected: 1 })).toBe(
      "Pin load needs a width of 1.",
    );
  });

  it("tells the user to fix the wiring when the chip cannot run", () => {
    expect(
      memoryTestFailureMessage({ type: "NotRunnable", error: { type: "InvalidMemory", block: 0 } }),
    ).toBe("The chip cannot run yet. Fix the wiring first.");
  });

  it.each(["write", "neighbour"] as const)("has a name for the %s step", (phase) => {
    expect(
      memoryTestFailureMessage({ type: "Unstable", phase, address: 0 }).length,
    ).toBeGreaterThan(0);
  });
});

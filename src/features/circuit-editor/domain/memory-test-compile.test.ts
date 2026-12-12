import { describe, expect, it, vi } from "vitest";

import { err } from "~/shared/result";

import { runMemoryTest } from "./memory-test";
import { chipWith } from "./memory-test.fixtures";

vi.mock("~/features/simulation", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  compileNetlist: () => err({ type: "InvalidMemory", block: 0 }),
}));

describe("runMemoryTest when the netlist does not compile", () => {
  it("returns the compile error as NotRunnable", () => {
    const { host, project } = chipWith({});
    expect(runMemoryTest(project, host.id)).toEqual({
      ok: false,
      error: { type: "NotRunnable", error: { type: "InvalidMemory", block: 0 } },
    });
  });
});

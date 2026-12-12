import { describe, expect, it } from "vitest";

import { runMemoryTest } from "./memory-test";
import { ram8FromNand } from "./ram8-nand.fixtures";

const RAM8 = 8;

describe("runMemoryTest on a RAM8 built from NAND", () => {
  it("passes the test for 8 words", () => {
    const project = ram8FromNand();
    expect(runMemoryTest(project, project.lastOpenedChipId)).toEqual({
      ok: true,
      value: { words: RAM8 },
    });
  });
});

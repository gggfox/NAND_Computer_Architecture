import { describe, expect, test } from "vitest";

import { newChip, piece, projectWith } from "./builders";
import { parseProjectFile, serializeProject } from "./format";

const part = piece({ type: "nand" });
const chip = newChip("Main", { pins: [], instances: [part], wires: [] });

describe("probe tags in the project file", () => {
  test("tags round-trip through the file", () => {
    const tagged = { ...chip, probes: [{ name: "A", instanceId: part.id, pin: 2 }] };
    const parsed = parseProjectFile(serializeProject(projectWith("p", [tagged])));
    expect(parsed.ok && parsed.value.chips[0]?.probes).toEqual(tagged.probes);
  });

  test("a file without tags still loads", () => {
    const parsed = parseProjectFile(serializeProject(projectWith("p", [chip])));
    expect(parsed.ok && parsed.value.chips[0]?.probes).toBeUndefined();
  });

  test("an empty probe name is refused", () => {
    const bad = { ...chip, probes: [{ name: "", instanceId: part.id, pin: 2 }] };
    const parsed = parseProjectFile(serializeProject(projectWith("p", [bad])));
    expect(parsed.ok).toBe(false);
  });
});

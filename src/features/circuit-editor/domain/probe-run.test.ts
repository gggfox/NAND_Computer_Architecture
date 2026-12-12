import { describe, expect, it } from "vitest";

import { createDemoProject } from "~/features/projects";
import { newChipId, newInstanceId } from "~/shared/ids";

import { probeRunOf } from "./probe-run";
import { act } from "./to-netlist-source.fixtures";

const demoRun = () => {
  const project = createDemoProject("x");
  const chipId = project.lastOpenedChipId;
  const nand = project.chips[0]?.draft.instances.at(2);
  expect(nand).toBeDefined();
  const target = { instanceId: nand?.id ?? newInstanceId(), pin: 2 };
  return { project: act(project, { type: "setProbe", chipId, name: "A", target }), chipId };
};

describe("probeRunOf", () => {
  it("reports ChipNotFound for an unknown chip", () => {
    const chipId = newChipId();
    expect(probeRunOf(createDemoProject("x"), chipId)).toEqual({
      ok: false,
      error: { type: "ChipNotFound", chipId },
    });
  });

  it("names no probe when nothing is tagged", () => {
    const project = createDemoProject("x");
    const run = probeRunOf(project, project.lastOpenedChipId);
    expect(run.ok && run.value.names).toEqual([]);
  });

  it("reads a tagged pin from the engine's output bits", () => {
    const { project, chipId } = demoRun();
    const run = probeRunOf(project, chipId);
    expect(run.ok && run.value.names).toEqual(["A"]);
    expect(run.ok && run.value.read([1])).toEqual(new Map([["A", 1]]));
  });
});

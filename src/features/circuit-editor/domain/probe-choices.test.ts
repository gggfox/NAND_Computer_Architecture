import { describe, expect, it } from "vitest";

import { createDemoProject } from "~/features/projects";

import { pinChoices, pinTargetKey } from "./probe-choices";

describe("pinChoices", () => {
  it("lists each whole pin of the circuit with a label that names its part", () => {
    const project = createDemoProject("x");
    const [chip] = project.chips;
    const choices = pinChoices(project, chip?.draft ?? { pins: [], instances: [], wires: [] });
    expect(choices.length).toBeGreaterThan(0);
    for (const choice of choices) {
      expect(choice.key).toBe(pinTargetKey(choice.target));
      expect(choice.label).toContain(" of ");
    }
    expect(choices.some((choice) => choice.label.includes("Output OUT"))).toBe(true);
  });
});

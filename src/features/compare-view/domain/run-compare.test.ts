import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { parseProjectFile } from "~/features/projects";
import type { Chip, Project } from "~/features/projects";
import { newChipId } from "~/shared/ids";

import { COMPARABLE_ISAS } from "./compare-isa";
import { runCompare, runMessage } from "./run-compare";

const FIXTURE = path.join(import.meta.dirname, "../../../../e2e/fixtures/compare-cpu.json");

const loaded = (): Project => {
  const parsed = parseProjectFile(readFileSync(FIXTURE, "utf-8"));
  expect(parsed.ok).toBe(true);
  return parsed.ok ? parsed.value : expect.unreachable();
};

const editedChip = (edit: (chip: Chip) => Chip): Project => {
  const project = loaded();
  return {
    ...project,
    chips: project.chips.map((chip) => (chip.id === project.lastOpenedChipId ? edit(chip) : chip)),
  };
};

const messageOf = (project: Project, text: string, chipId = project.lastOpenedChipId): string => {
  const [isa] = COMPARABLE_ISAS;
  return isa === undefined
    ? expect.unreachable()
    : runMessage(runCompare({ project, chipId, inputs: new Map(), isa, text }));
};

const withoutProbe = (name: string): Project =>
  editedChip((chip) => ({ ...chip, probes: chip.probes?.filter((tag) => tag.name !== name) }));

describe("runCompare on the compare CPU", () => {
  it("matches the reference when the circuit agrees", () => {
    expect(messageOf(loaded(), "@1")).toBe("Your CPU matches the reference after 1 instructions.");
  });

  it("names the first difference", () => {
    expect(messageOf(loaded(), "@2")).toBe(
      "Your CPU differs at instruction 1 (`@2`): A = 1, expected 2.",
    );
  });

  it("names a probe that has no pin", () => {
    expect(messageOf(withoutProbe("PC"), "@1")).toBe(
      "Tag a chip with the probe name PC before you compare.",
    );
  });

  it("names the line of an assembly error", () => {
    expect(messageOf(loaded(), "@1\n???")).toBe("Line 2 of the program is not valid.");
  });
});

describe("runCompare when the run cannot start or finish", () => {
  it("reports an instruction that does not finish", () => {
    const project = editedChip((chip) => {
      const constant = chip.probes?.find((tag) => tag.name === "A");
      return {
        ...chip,
        probes: chip.probes?.map((tag) =>
          tag.name === "PC" && constant !== undefined ? { ...constant, name: "PC" } : tag,
        ),
      };
    });
    expect(messageOf(project, "@1")).toBe("Your CPU did not finish instruction 1.");
  });

  it("asks for a ROM part when the chip has none", () => {
    const project = editedChip((chip) => ({
      ...chip,
      draft: {
        ...chip.draft,
        instances: chip.draft.instances.filter((item) => item.kind.type !== "rom"),
        wires: chip.draft.wires.slice(1),
      },
    }));
    expect(messageOf(project, "@1")).toBe(
      "Place a ROM part in the open chip. The compare loads the program into it.",
    );
  });

  it("reports a circuit with an unconnected pin", () => {
    const project = editedChip((chip) => ({
      ...chip,
      draft: { ...chip.draft, wires: chip.draft.wires.slice(0, 2) },
    }));
    expect(messageOf(project, "@1")).toContain("unconnected input");
  });
});

describe("runCompare when the ROM or the chip is wrong", () => {
  it("reports a program that does not fit the ROM words", () => {
    const project = editedChip((chip) => ({
      ...chip,
      draft: {
        ...chip.draft,
        instances: chip.draft.instances.map((item) =>
          item.kind.type === "rom"
            ? { ...item, kind: { ...item.kind, wordWidth: 8 as const } }
            : item,
        ),
      },
    }));
    expect(messageOf(project, "@300")).not.toContain("Your CPU");
  });

  it("reports an unknown chip", () => {
    expect(messageOf(loaded(), "@1", newChipId())).not.toContain("Your CPU");
  });
});

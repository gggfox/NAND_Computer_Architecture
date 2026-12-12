/* oxlint-disable typescript/prefer-readonly-parameter-types -- test fixtures carry branded ids (mutable object types); none is mutated */
import { describe, expect, test } from "vitest";

import { newChip, piece, projectWith } from "./builders";
import { parseProjectFile, parseStoredProject, serializeProject } from "./format";
import type { InstanceKind, Project } from "./model";

const projectWithPart = (kind: InstanceKind): Project =>
  projectWith("p", [newChip("Main", { pins: [], instances: [piece(kind)], wires: [] })]);

const rom = {
  type: "rom",
  wordWidth: 32,
  size: 32_768,
  words: [{ address: 1, value: 4_294_967_295 }],
} as const;

const ram = {
  type: "ram",
  wordWidth: 16,
  size: 1024,
  words: [{ address: 5, value: 65_535 }],
} as const;

const partsOf = (project: Project) => project.chips[0]?.draft.instances.map((item) => item.kind);

const fileWith = (kind: unknown): string => {
  const base = projectWithPart(ram);
  const [chip] = base.chips;
  const [instance] = chip?.draft.instances ?? [];
  const draft = { ...chip?.draft, instances: [{ ...instance, kind }] };
  const project = { ...base, chips: [{ ...chip, draft }] };
  return JSON.stringify({ format: "nand-project", version: 1, project });
};

const sizedRom = (size: number): Project =>
  projectWithPart({ type: "rom", wordWidth: 16, size, words: [] });

describe("memory parts in the project file", () => {
  test("a RAM and a ROM round-trip through the file", () => {
    for (const kind of [ram, rom]) {
      const text = serializeProject(projectWithPart(kind));
      const parsed = parseProjectFile(text);
      expect(parsed.ok && partsOf(parsed.value)).toEqual([kind]);
    }
  });

  test("a big empty RAM saves no words", () => {
    const empty = { type: "ram", wordWidth: 16, size: 16_384, words: [] } as const;
    const text = serializeProject(projectWithPart(empty));
    expect(text.length).toBeLessThan(2000);
    expect(text).toContain('"words": []');
  });

  test.each([
    ["a word width that is not allowed", { ...ram, wordWidth: 12 }],
    ["a RAM past 16K words", { ...ram, size: 16_385 }],
    ["a size of 0", { ...ram, size: 0 }],
    ["a word past the size", { ...ram, words: [{ address: 1024, value: 1 }] }],
    ["a word past the width", { ...ram, wordWidth: 8, words: [{ address: 0, value: 256 }] }],
    ["a negative address", { ...ram, words: [{ address: -1, value: 1 }] }],
  ])("rejects %s", (_name, kind) => {
    expect(parseStoredProject(fileWith(kind)).ok).toBe(false);
  });

  test("a ROM of 32K words is allowed and a ROM of 32K + 1 is not", () => {
    const allowed = parseProjectFile(serializeProject(sizedRom(32_768)));
    const refused = parseProjectFile(serializeProject(sizedRom(32_769)));
    expect([allowed.ok, refused.ok]).toEqual([true, false]);
  });
});

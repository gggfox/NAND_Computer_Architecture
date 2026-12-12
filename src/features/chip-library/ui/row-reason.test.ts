import { describe, expect, it } from "vitest";

import { EMPTY_CIRCUIT, newChip, projectWith, unlockMemory } from "~/features/projects";
import type { Project } from "~/features/projects";

import { libraryTree } from "../domain/library-tree";
import type { LibraryNode } from "../domain/library-tree";
import { reasonOf } from "./row-reason";

const HINT = /^Locked\./u;

const builtin = (project: Project, key: string): LibraryNode | undefined => {
  const [main] = project.chips;
  const [first] = main === undefined ? [] : libraryTree(project, main.id);
  return first?.type === "builtins" ? first.children.find((node) => node.key === key) : undefined;
};

describe("reasonOf", () => {
  const project = projectWith("p", [newChip("Main", EMPTY_CIRCUIT, { saved: true })]);

  it("gives the locked hint for a locked RAM row", () => {
    const node = builtin(project, "builtin:ram");
    expect(node === undefined ? undefined : reasonOf(node)).toMatch(HINT);
  });

  it("gives no reason for a NAND row or an unlocked RAM row", () => {
    const nand = builtin(project, "builtin:nand");
    const ram = builtin(unlockMemory(project), "builtin:ram");
    expect(nand === undefined ? "missing" : reasonOf(nand)).toBeUndefined();
    expect(ram === undefined ? "missing" : reasonOf(ram)).toBeUndefined();
  });
});

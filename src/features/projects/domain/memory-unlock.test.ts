import { describe, expect, test } from "vitest";

import demo from "../fixtures/v1-demo.json";
import { newChip, projectWith } from "./builders";
import {
  parseProjectFile,
  parseStoredProject,
  serializeProject,
  serializeStoredProject,
} from "./format";
import { isMemoryUnlocked, unlockMemory } from "./memory-unlock";

const base = () => projectWith("Test", [newChip("Main")]);

describe("memory unlock", () => {
  test("a new project is locked", () => {
    expect(isMemoryUnlocked(base())).toBe(false);
  });
  test("a v1 fixture without the key loads as locked", () => {
    const result = parseProjectFile(JSON.stringify(demo));
    expect(result.ok && isMemoryUnlocked(result.value)).toBe(false);
  });
  test("unlockMemory sets the flag and keeps other fields", () => {
    const project = base();
    const unlocked = unlockMemory(project);
    expect(isMemoryUnlocked(unlocked)).toBe(true);
    expect(unlocked.id).toBe(project.id);
    expect(isMemoryUnlocked(project)).toBe(false);
  });
  test("the unlock survives export and import and stored round trips", () => {
    const unlocked = unlockMemory(base());
    const exported = parseProjectFile(serializeProject(unlocked));
    const stored = parseStoredProject(serializeStoredProject(unlocked));
    expect(exported.ok && isMemoryUnlocked(exported.value)).toBe(true);
    expect(stored.ok && isMemoryUnlocked(stored.value)).toBe(true);
  });
  test("a non-boolean value is rejected", () => {
    const bad = { ...demo, project: { ...demo.project, memoryUnlocked: "yes" } };
    expect(parseProjectFile(JSON.stringify(bad)).ok).toBe(false);
  });
});

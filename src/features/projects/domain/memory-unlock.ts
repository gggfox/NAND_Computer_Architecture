import type { Project } from "./model";

/** A project is locked until the user's own RAM passes the memory test (ADR 58). */
export const isMemoryUnlocked = (project: Pick<Project, "memoryUnlocked">): boolean =>
  project.memoryUnlocked === true;

/* oxlint-disable-next-line typescript/prefer-readonly-parameter-types -- branded ids are mutable object types; the value is never mutated */
export const unlockMemory = (project: Project): Project =>
  isMemoryUnlocked(project) ? project : { ...project, memoryUnlocked: true };

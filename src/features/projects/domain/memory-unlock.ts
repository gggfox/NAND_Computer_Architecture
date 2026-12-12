import type { Project } from "./model";

/** A project is locked until the user's own RAM passes the memory test (ADR 58). */
export const isMemoryUnlocked = (project: Pick<Project, "memoryUnlocked">): boolean =>
  project.memoryUnlocked === true;

interface MemoryFlag {
  readonly memoryUnlocked?: boolean | undefined;
}

export const unlockMemory = <Subject extends MemoryFlag>(project: Subject): Subject => ({
  ...project,
  memoryUnlocked: true,
});

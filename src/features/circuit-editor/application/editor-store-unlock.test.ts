import { describe, expect, it } from "vitest";

import { createDemoProject, isMemoryUnlocked, pinDef } from "~/features/projects";
import { newInstanceId } from "~/shared/ids";

import { createEditorStore } from "./editor-store";
import { fakeRepo, SAVED } from "./editor-store.fixtures";

describe("createEditorStore unlockMemory", () => {
  it("starts locked and unlocks the project", () => {
    const store = createEditorStore(createDemoProject("x"), fakeRepo(SAVED).repo);
    expect(isMemoryUnlocked(store.getState().history.present)).toBe(false);
    store.getState().unlockMemory();
    expect(isMemoryUnlocked(store.getState().history.present)).toBe(true);
  });

  it("undo never locks the project again", () => {
    const store = createEditorStore(createDemoProject("x"), fakeRepo(SAVED).repo);
    store.getState().dispatch({
      type: "addPin",
      chipId: store.getState().chipId,
      pin: pinDef("C", "input"),
      instanceId: newInstanceId(),
      position: { x: 0, y: 160 },
    });
    store.getState().unlockMemory();
    store.getState().undo();
    expect(isMemoryUnlocked(store.getState().history.present)).toBe(true);
  });

  it("saves the unlock", async () => {
    const { repo, saved } = fakeRepo(SAVED);
    const store = createEditorStore(createDemoProject("x"), repo);
    store.getState().unlockMemory();
    await store.getState().flush();
    expect(saved.at(-1)?.memoryUnlocked).toBe(true);
  });
});

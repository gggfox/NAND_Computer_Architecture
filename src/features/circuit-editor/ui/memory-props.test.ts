import { assert, describe, expect, it } from "vitest";

import { createDemoProject, piece } from "~/features/projects";

import { createEditorStore } from "../application/editor-store";
import { fakeRepo, SAVED } from "../application/editor-store.fixtures";
import { firstMemoryOf, memoryPropsOf } from "./memory-props";

const storeWith = (kind: "ram" | "rom") => {
  const store = createEditorStore(createDemoProject("x"), fakeRepo(SAVED).repo);
  const part = piece({ type: kind, wordWidth: 16, size: 16, words: [] }, { x: 400, y: 0 });
  const { chipId } = store.getState();
  const placed = store.getState().dispatch({ type: "placeChip", chipId, instance: part });
  assert(placed.ok);
  return { store, part, chipId };
};

describe("memory props of the open chip", () => {
  it("finds no memory in the demo chip", () => {
    const store = createEditorStore(createDemoProject("x"), fakeRepo(SAVED).repo);
    expect(firstMemoryOf(store.getState())).toBeUndefined();
  });

  it("gives a RAM an edit action and no hex loader", () => {
    const { store, part, chipId } = storeWith("ram");
    expect(firstMemoryOf(store.getState())).toBe(part.id);
    const props = memoryPropsOf(store.getState(), part.id);
    assert(props !== undefined);
    expect(props.onLoadWords).toBeUndefined();
    props.onEdit(3, 9);
    const kind = store
      .getState()
      .history.present.chips.find((chip) => chip.id === chipId)
      ?.draft.instances.find((item) => item.id === part.id)?.kind;
    expect(kind?.type === "ram" && kind.words).toEqual([{ address: 3, value: 9 }]);
  });

  it("gives a ROM a hex loader", () => {
    const { store, part, chipId } = storeWith("rom");
    const props = memoryPropsOf(store.getState(), part.id);
    props?.onLoadWords?.([{ address: 1, value: 5 }]);
    const kind = store
      .getState()
      .history.present.chips.find((chip) => chip.id === chipId)
      ?.draft.instances.find((item) => item.id === part.id)?.kind;
    expect(kind?.type === "rom" && kind.words).toEqual([{ address: 1, value: 5 }]);
  });

  it("gives nothing for a part that is not a memory", () => {
    const store = createEditorStore(createDemoProject("x"), fakeRepo(SAVED).repo);
    const nand = store.getState().history.present.chips[0]?.draft.instances.at(0);
    assert(nand !== undefined);
    expect(memoryPropsOf(store.getState(), nand.id)).toBeUndefined();
  });
});

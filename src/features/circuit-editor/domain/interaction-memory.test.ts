import { describe, expect, it } from "vitest";

import { piece } from "~/features/projects";

import { buildIndex } from "./hit-test";
import { interact } from "./interact";
import type { InteractionContext } from "./interaction";
import { command, gesture, screen, setup } from "./interaction.fixtures";
import { selectInstances } from "./selection";

const ram = piece({ type: "ram", wordWidth: 16, size: 64, words: [] }, { x: 400, y: 200 });
const INSIDE_RAM = screen(460, 240);

const withRam = () => {
  const base = setup();
  const circuit = { ...base.circuit, instances: [...base.circuit.instances, ram] };
  const scene = { ...base.context.scene, circuit };
  const context: InteractionContext = { ...base.context, scene, index: () => buildIndex(scene) };
  return { ...base, context };
};

describe("the memory view", () => {
  it("opens on a double-click on a RAM part", () => {
    const { context, state } = withRam();
    const result = gesture(state, context, { type: "doubleTap", point: INSIDE_RAM });
    expect(result.state.memory).toBe(ram.id);
  });

  it("ignores a double-click on a NAND and on empty canvas", () => {
    const { context, state } = withRam();
    expect(
      gesture(state, context, { type: "doubleTap", point: screen(220, 80) }).state.memory,
    ).toBe(undefined);
    expect(
      gesture(state, context, { type: "doubleTap", point: screen(700, 500) }).state.memory,
    ).toBe(undefined);
  });

  it("opens from a command for the named part or the lone selected part", () => {
    const { context, state } = withRam();
    const named = command(state, context, { type: "openMemory", instanceId: ram.id });
    expect(named.state.memory).toBe(ram.id);
    const selected = command({ ...state, selection: selectInstances([ram.id]) }, context, {
      type: "openMemory",
    });
    expect(selected.state.memory).toBe(ram.id);
  });

  it("does not open for a part that is not a memory", () => {
    const { context, state, nand } = withRam();
    const result = command(state, context, { type: "openMemory", instanceId: nand.id });
    expect(result.state.memory).toBeUndefined();
  });

  it("closes, and closes when its part is gone", () => {
    const { context, state } = withRam();
    const open = command(state, context, { type: "openMemory", instanceId: ram.id }).state;
    expect(command(open, context, { type: "closeMemory" }).state.memory).toBeUndefined();
    const gone = setup().context;
    expect(interact(open, { type: "historyChanged" }, gone).state.memory).toBeUndefined();
  });
});

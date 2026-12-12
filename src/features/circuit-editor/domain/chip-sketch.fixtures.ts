import { expect } from "vitest";

import { newChip, pinDef, pinPiece, piece, wire } from "~/features/projects";
import type {
  BitWidth,
  Chip,
  ChipInstance,
  PinDef,
  PinKey,
  PinRef,
  Wire,
} from "~/features/projects";

const NAND_OUT = 2;
const PER_ROW = 80;
const ROW = 80;
const COLUMN = 240;
const NAND_PINS: Readonly<Record<string, PinKey>> = { "0": 0, "1": 1, out: NAND_OUT };

export type Part = Chip | "nand" | "clock";
export type PinSpec = readonly [name: string, width?: BitWidth];
export type Link = readonly [from: string, to: string, width?: BitWidth];

export interface Sketch {
  readonly name: string;
  readonly saved: boolean;
  readonly inputs: readonly PinSpec[];
  readonly outputs: readonly PinSpec[];
  readonly parts: Readonly<Record<string, Part>>;
  readonly links: readonly Link[];
}

const spot = (index: number) => ({
  x: (index % PER_ROW) * COLUMN,
  y: Math.floor(index / PER_ROW) * ROW,
});

const instanceOf = (part: Part, index: number): ChipInstance => {
  if (part === "nand" || part === "clock") {
    return piece({ type: part }, spot(index));
  }
  return piece({ type: "custom", chipId: part.id }, spot(index));
};

const pinKeyOf = (part: Part, name: string): PinKey => {
  if (part === "nand") {
    return NAND_PINS[name] ?? 0;
  }
  if (part === "clock") {
    return 0;
  }
  const found = part.draft.pins.find((def) => def.name === name);
  if (found === undefined) {
    return expect.unreachable(`pin ${name} of ${part.name}`);
  }
  return found.id;
};

interface Placed {
  readonly instance: ChipInstance;
  readonly part: Part | undefined;
}

const refOf = (placed: ReadonlyMap<string, Placed>, text: string): PinRef => {
  const [pinText = "", bitText] = text.split(":");
  const [partName = "", pinName = ""] = pinText.split(".");
  const found = placed.get(partName);
  if (found === undefined) {
    return expect.unreachable(`part ${partName}`);
  }
  const pin = found.part === undefined ? 0 : pinKeyOf(found.part, pinName);
  const base = { instanceId: found.instance.id, pin };
  return bitText === undefined ? base : { ...base, bit: Number(bitText) };
};

const placeAll = (sketch: Sketch, defs: readonly PinDef[]): Map<string, Placed> => {
  const placed = new Map<string, Placed>();
  for (const [index, def] of defs.entries()) {
    placed.set(def.name, { instance: pinPiece(def, spot(index)), part: undefined });
  }
  for (const [name, part] of Object.entries(sketch.parts)) {
    placed.set(name, { instance: instanceOf(part, placed.size), part });
  }
  return placed;
};

export const assemble = (sketch: Sketch): Chip => {
  const defs: readonly PinDef[] = [
    ...sketch.inputs.map(([name, width]) => pinDef(name, "input", width)),
    ...sketch.outputs.map(([name, width]) => pinDef(name, "output", width)),
  ];
  const placed = placeAll(sketch, defs);
  const wires: readonly Wire[] = sketch.links.map(([from, to, width]) =>
    wire(refOf(placed, from), refOf(placed, to), width),
  );
  const instances = [...placed.values()].map((item) => item.instance);
  return newChip(sketch.name, { pins: [...defs], instances, wires }, { saved: sketch.saved });
};

import { MEMORY_PIN, piece, wire } from "~/features/projects";
import type { BitWidth, ChipInstance, Wire } from "~/features/projects";

import { end, io, nandPart, single } from "./to-netlist-source.fixtures";

const WORD = 16;
const NIBBLE = 4;
const RAM8 = 8;
const NAND_OUT = 2;

export interface Build {
  readonly addressBits?: BitWidth;
  readonly size?: number;
  readonly alwaysWrite?: boolean;
  /** Adds a NAND wired to itself, which never settles. */
  readonly ring?: boolean;
  readonly names?: readonly [string, string, string];
}

export const NAMES = ["in", "load", "address"] as const;

interface Extra {
  readonly parts: readonly ChipInstance[];
  readonly wires: readonly Wire[];
  readonly write?: ChipInstance;
}

/** A write signal that is always 1: NAND(load, NAND(load, load)). */
const alwaysWriteGates = (load: ChipInstance): Extra => {
  const [notLoad, always] = [nandPart(), nandPart()];
  return {
    parts: [notLoad, always],
    write: always,
    wires: [
      wire(end(load), end(notLoad, 0)),
      wire(end(load), end(notLoad, 1)),
      wire(end(load), end(always, 0)),
      wire(end(notLoad, NAND_OUT), end(always, 1)),
    ],
  };
};

const ringGate = (): Extra => {
  const loop = nandPart();
  return {
    parts: [loop],
    wires: [wire(end(loop, NAND_OUT), end(loop, 0)), wire(end(loop, NAND_OUT), end(loop, 1))],
  };
};

const NOTHING: Extra = { parts: [], wires: [] };

export const chipWith = ({
  addressBits = NIBBLE,
  size = RAM8,
  alwaysWrite = false,
  ring = false,
  names = NAMES,
}: Build) => {
  const [dataName, loadName, addressName] = names;
  const pins = io([[addressName, addressBits], [dataName, WORD], loadName], [["out", WORD]]);
  const ram = piece({ type: "ram", wordWidth: WORD, size, words: [] });
  const clock = piece({ type: "clock" });
  const loadPiece = pins.piece(loadName);
  const gates = alwaysWrite ? alwaysWriteGates(loadPiece) : NOTHING;
  const loop = ring ? ringGate() : NOTHING;
  const writeFrom = gates.write === undefined ? end(loadPiece) : end(gates.write, NAND_OUT);
  const wires = [
    wire(end(pins.piece(addressName)), end(ram, MEMORY_PIN.address), addressBits),
    wire(end(pins.piece(dataName)), end(ram, MEMORY_PIN.dataIn), WORD),
    wire(writeFrom, end(ram, MEMORY_PIN.write)),
    wire(end(clock), end(ram, MEMORY_PIN.clock)),
    wire(end(ram, MEMORY_PIN.dataOut), end(pins.piece("out")), WORD),
    ...gates.wires,
    ...loop.wires,
  ];
  return single({ pins, parts: [ram, clock, ...gates.parts, ...loop.parts], wires });
};

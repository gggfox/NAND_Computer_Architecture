/* oxlint-disable eslint/max-statements, eslint/id-length, eslint/no-magic-numbers */
import { expect } from "vitest";

import { newChip, pinDef, pinPiece, piece, projectWith, wire } from "~/features/projects";
import type {
  BitWidth,
  Chip,
  ChipInstance,
  PinDef,
  PinKey,
  PinRef,
  Project,
  Wire,
} from "~/features/projects";

const WORD = 16;
const WORDS = 8;
const ADDRESS_BITS = 4;
const SELECT_BITS = 3;
const NAND_OUT = 2;
const ROW = 80;
const COLUMN = 240;
const SEED = 7;
interface Position {
  readonly x: number;
  readonly y: number;
}

class Sheet {
  readonly pins: PinDef[] = [];
  readonly instances: ChipInstance[] = [];
  readonly wires: Wire[] = [];
  private count = 0;

  input(name: string, width: BitWidth = 1): ChipInstance {
    return this.pin(pinDef(name, "input", width));
  }

  output(name: string, width: BitWidth = 1): ChipInstance {
    return this.pin(pinDef(name, "output", width));
  }

  private pin(def: PinDef): ChipInstance {
    this.pins.push(def);
    const placed = pinPiece(def, this.next());
    this.instances.push(placed);
    return placed;
  }

  nand(): ChipInstance {
    return this.add(piece({ type: "nand" }, this.next()));
  }

  clock(): ChipInstance {
    return this.add(piece({ type: "clock" }, this.next()));
  }

  use(chip: Chip): ChipInstance {
    return this.add(piece({ type: "custom", chipId: chip.id }, this.next()));
  }

  join(from: PinRef, to: PinRef, width: BitWidth = 1): void {
    this.wires.push(wire(from, to, width));
  }

  build(name: string, saved: boolean): Chip {
    const circuit = { pins: this.pins, instances: this.instances, wires: this.wires };
    return newChip(name, circuit, { saved });
  }

  private add(placed: ChipInstance): ChipInstance {
    this.instances.push(placed);
    return placed;
  }

  private next(): Position {
    const index = this.count;
    this.count += 1;
    return { x: (index % ROW) * COLUMN, y: Math.floor(index / ROW) * ROW };
  }
}

const at = (part: ChipInstance, pin: PinKey = 0, bit?: number): PinRef =>
  bit === undefined ? { instanceId: part.id, pin } : { instanceId: part.id, pin, bit };

const pinOf = (chip: Chip, name: string): PinKey => {
  const found = chip.draft.pins.find((def) => def.name === name);
  if (found === undefined) {
    expect.unreachable(`pin ${name} of ${chip.name}`);
  }
  return found.id;
};

const andChip = (): Chip => {
  const sheet = new Sheet();
  const [a, b, y] = [sheet.input("a"), sheet.input("b"), sheet.output("y")];
  const [first, invert] = [sheet.nand(), sheet.nand()];
  sheet.join(at(a), at(first, 0));
  sheet.join(at(b), at(first, 1));
  sheet.join(at(first, NAND_OUT), at(invert, 0));
  sheet.join(at(first, NAND_OUT), at(invert, 1));
  sheet.join(at(invert, NAND_OUT), at(y));
  return sheet.build("And", true);
};

const latchChip = (): Chip => {
  const sheet = new Sheet();
  const [d, e, q] = [sheet.input("d"), sheet.input("e"), sheet.output("q")];
  const [set, reset, hold, holdBar] = [sheet.nand(), sheet.nand(), sheet.nand(), sheet.nand()];
  sheet.join(at(d), at(set, 0));
  sheet.join(at(e), at(set, 1));
  sheet.join(at(set, NAND_OUT), at(reset, 0));
  sheet.join(at(e), at(reset, 1));
  sheet.join(at(set, NAND_OUT), at(hold, 0));
  sheet.join(at(holdBar, NAND_OUT), at(hold, 1));
  sheet.join(at(reset, NAND_OUT), at(holdBar, 0));
  sheet.join(at(hold, NAND_OUT), at(holdBar, 1));
  sheet.join(at(hold, NAND_OUT), at(q));
  return sheet.build("Latch", true);
};

const bitChip = (latch: Chip): Chip => {
  const sheet = new Sheet();
  const [d, load, notLoad] = [sheet.input("d"), sheet.input("load"), sheet.input("load_n")];
  const [clk, notClk, q] = [sheet.input("clk"), sheet.input("clk_n"), sheet.output("q")];
  const [take, keep, next] = [sheet.nand(), sheet.nand(), sheet.nand()];
  sheet.join(at(d), at(take, 0));
  sheet.join(at(load), at(take, 1));
  sheet.join(at(notLoad), at(keep, 1));
  sheet.join(at(take, NAND_OUT), at(next, 0));
  sheet.join(at(keep, NAND_OUT), at(next, 1));
  const [master, slave] = [sheet.use(latch), sheet.use(latch)];
  sheet.join(at(next, NAND_OUT), at(master, pinOf(latch, "d")));
  sheet.join(at(notClk), at(master, pinOf(latch, "e")));
  sheet.join(at(master, pinOf(latch, "q")), at(slave, pinOf(latch, "d")));
  sheet.join(at(clk), at(slave, pinOf(latch, "e")));
  sheet.join(at(slave, pinOf(latch, "q")), at(q));
  sheet.join(at(slave, pinOf(latch, "q")), at(keep, 0));
  return sheet.build("Bit", true);
};

const wordChip = (bitCell: Chip): Chip => {
  const sheet = new Sheet();
  const [data, load, clk] = [sheet.input("in", WORD), sheet.input("load"), sheet.input("clk")];
  const out = sheet.output("out", WORD);
  const [notLoad, notClk] = [sheet.nand(), sheet.nand()];
  for (const [from, gate] of [
    [load, notLoad],
    [clk, notClk],
  ] as const) {
    sheet.join(at(from), at(gate, 0));
    sheet.join(at(from), at(gate, 1));
  }
  for (let bit = 0; bit < WORD; bit += 1) {
    const cell = sheet.use(bitCell);
    sheet.join(at(data, 0, bit), at(cell, pinOf(bitCell, "d")));
    sheet.join(at(load), at(cell, pinOf(bitCell, "load")));
    sheet.join(at(notLoad, NAND_OUT), at(cell, pinOf(bitCell, "load_n")));
    sheet.join(at(clk), at(cell, pinOf(bitCell, "clk")));
    sheet.join(at(notClk, NAND_OUT), at(cell, pinOf(bitCell, "clk_n")));
    sheet.join(at(cell, pinOf(bitCell, "q")), at(out, 0, bit));
  }
  return sheet.build("Word", true);
};

const and4Chip = (and: Chip): Chip => {
  const sheet = new Sheet();
  const inputs = ["a", "b", "c", "d"].map((name) => sheet.input(name));
  const y = sheet.output("y");
  const [left, right, both] = [sheet.use(and), sheet.use(and), sheet.use(and)];
  const [a, b, c, d] = inputs;
  const pairs: readonly (readonly [ChipInstance | undefined, ChipInstance, string])[] = [
    [a, left, "a"],
    [b, left, "b"],
    [c, right, "a"],
    [d, right, "b"],
  ];
  for (const [from, to, name] of pairs) {
    if (from !== undefined) {
      sheet.join(at(from), at(to, pinOf(and, name)));
    }
  }
  sheet.join(at(left, pinOf(and, "y")), at(both, pinOf(and, "a")));
  sheet.join(at(right, pinOf(and, "y")), at(both, pinOf(and, "b")));
  sheet.join(at(both, pinOf(and, "y")), at(y));
  return sheet.build("And4", true);
};

const muxChip = (and4: Chip): Chip => {
  const sheet = new Sheet();
  const selects = Array.from({ length: WORDS }, (_unused, index) =>
    sheet.input(`s${String(index)}`),
  );
  const bits = Array.from({ length: WORDS }, (_unused, index) => sheet.input(`q${String(index)}`));
  const y = sheet.output("y");
  const terms = selects.map((select, index) => {
    const term = sheet.nand();
    sheet.join(at(select), at(term, 0));
    sheet.join(at(bits[index] ?? select), at(term, 1));
    return term;
  });
  const [low, high] = [sheet.use(and4), sheet.use(and4)];
  for (const [index, term] of terms.entries()) {
    const group = index < WORDS / 2 ? low : high;
    sheet.join(at(term, NAND_OUT), at(group, pinOf(and4, ["a", "b", "c", "d"][index % 4] ?? "a")));
  }
  const last = sheet.nand();
  sheet.join(at(low, pinOf(and4, "y")), at(last, 0));
  sheet.join(at(high, pinOf(and4, "y")), at(last, 1));
  sheet.join(at(last, NAND_OUT), at(y));
  return sheet.build("Mux8", true);
};

interface Decoder {
  readonly literal: (bit: number, high: boolean) => PinRef;
}

const addressLiterals = (sheet: Sheet, address: ChipInstance): Decoder => {
  const inverted = Array.from({ length: SELECT_BITS }, (_unused, bit) => {
    const gate = sheet.nand();
    sheet.join(at(address, 0, bit), at(gate, 0));
    sheet.join(at(address, 0, bit), at(gate, 1));
    return gate;
  });
  return {
    literal: (bit, high) => {
      const gate = inverted[bit];
      return high || gate === undefined ? at(address, 0, bit) : at(gate, NAND_OUT);
    },
  };
};

const mainChip = (parts: {
  readonly and4: Chip;
  readonly word: Chip;
  readonly mux: Chip;
}): Chip => {
  const { and4, word, mux } = parts;
  const sheet = new Sheet();
  const data = sheet.input("in", WORD);
  const load = sheet.input("load");
  const address = sheet.input("address", ADDRESS_BITS);
  const out = sheet.output("out", WORD);
  const clock = sheet.clock();
  const decoder = addressLiterals(sheet, address);
  const words = Array.from({ length: WORDS }, (_unused, index) => {
    const row = sheet.use(word);
    const write = sheet.use(and4);
    const read = sheet.use(and4);
    const high = (bit: number): boolean => ((index >> bit) & 1) === 1;
    for (const gate of [write, read]) {
      for (let bit = 0; bit < SELECT_BITS; bit += 1) {
        sheet.join(
          decoder.literal(bit, high(bit)),
          at(gate, pinOf(and4, ["a", "b", "c"][bit] ?? "a")),
        );
      }
    }
    sheet.join(at(load), at(write, pinOf(and4, "d")));
    sheet.join(decoder.literal(SELECT_BITS - 1, high(SELECT_BITS - 1)), at(read, pinOf(and4, "d")));
    sheet.join(at(data, 0), at(row, pinOf(word, "in")), WORD);
    sheet.join(at(write, pinOf(and4, "y")), at(row, pinOf(word, "load")));
    sheet.join(at(clock), at(row, pinOf(word, "clk")));
    return { row, read };
  });
  const [readPin, wordOut] = [pinOf(and4, "y"), pinOf(word, "out")];
  for (let bit = 0; bit < WORD; bit += 1) {
    const column = sheet.use(mux);
    for (const [index, { row, read }] of words.entries()) {
      const [selectPin, bitPin] = [
        pinOf(mux, `s${String(index)}`),
        pinOf(mux, `q${String(index)}`),
      ];
      sheet.join(at(read, readPin), at(column, selectPin));
      sheet.join(at(row, wordOut, bit), at(column, bitPin));
    }
    sheet.join(at(column, pinOf(mux, "y")), at(out, 0, bit));
  }
  return sheet.build("RAM8", false);
};

export const ram8FromNand = (): Project => {
  const and = andChip();
  const and4 = and4Chip(and);
  const latch = latchChip();
  const bitCell = bitChip(latch);
  const word = wordChip(bitCell);
  const mux = muxChip(and4);
  const main = mainChip({ and4, word, mux });
  return projectWith("RAM8 from NAND", [main, word, bitCell, mux, and4, and, latch], SEED);
};

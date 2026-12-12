import { projectWith } from "~/features/projects";
import type { Chip, Project } from "~/features/projects";

import { assemble } from "./chip-sketch.fixtures";
import type { Link, PinSpec, Part } from "./chip-sketch.fixtures";

const WORD = 16;
const WORDS = 8;
const ADDRESS_BITS = 4;
const SELECT_BITS = 3;
const GROUP = 4;
const HALF = 4;
const SEED = 7;
const AND4_INPUTS = ["a", "b", "c", "d"] as const;

const indexes = (count: number): readonly number[] =>
  Array.from({ length: count }, (_unused, index) => index);
const each = (count: number, make: (index: number) => readonly Link[]): readonly Link[] =>
  indexes(count).flatMap((index) => make(index));
const keyOf = (prefix: string, index: number): string => `${prefix}${String(index)}`;
const names = (prefix: string, count: number): readonly string[] =>
  indexes(count).map((index) => keyOf(prefix, index));
const parts = (prefix: string, count: number, part: Part): Record<string, Part> =>
  Object.fromEntries(names(prefix, count).map((name) => [name, part]));
const tie = (from: string, gate: string): readonly Link[] => [
  [from, `${gate}.0`],
  [from, `${gate}.1`],
];

const andChip = (): Chip =>
  assemble({
    name: "And",
    saved: true,
    inputs: [["a"], ["b"]],
    outputs: [["y"]],
    parts: { first: "nand", invert: "nand" },
    links: [["a", "first.0"], ["b", "first.1"], ...tie("first.out", "invert"), ["invert.out", "y"]],
  });

const latchChip = (): Chip =>
  assemble({
    name: "Latch",
    saved: true,
    inputs: [["d"], ["e"]],
    outputs: [["q"]],
    parts: { set: "nand", reset: "nand", hold: "nand", holdBar: "nand" },
    links: [
      ["d", "set.0"],
      ["e", "set.1"],
      ["set.out", "reset.0"],
      ["e", "reset.1"],
      ["set.out", "hold.0"],
      ["holdBar.out", "hold.1"],
      ["reset.out", "holdBar.0"],
      ["hold.out", "holdBar.1"],
      ["hold.out", "q"],
    ],
  });

const bitChip = (latch: Chip): Chip =>
  assemble({
    name: "Bit",
    saved: true,
    inputs: [["d"], ["load"], ["load_n"], ["clk"], ["clk_n"]],
    outputs: [["q"]],
    parts: { take: "nand", keep: "nand", next: "nand", master: latch, slave: latch },
    links: [
      ["d", "take.0"],
      ["load", "take.1"],
      ["load_n", "keep.1"],
      ["take.out", "next.0"],
      ["keep.out", "next.1"],
      ["next.out", "master.d"],
      ["clk_n", "master.e"],
      ["master.q", "slave.d"],
      ["clk", "slave.e"],
      ["slave.q", "q"],
      ["slave.q", "keep.0"],
    ],
  });

const bitLinks = (bit: number): readonly Link[] => {
  const cell = keyOf("cell", bit);
  const bitRef = `:${String(bit)}`;
  return [
    [`in${bitRef}`, `${cell}.d`],
    ["load", `${cell}.load`],
    ["loadBar.out", `${cell}.load_n`],
    ["clk", `${cell}.clk`],
    ["clkBar.out", `${cell}.clk_n`],
    [`${cell}.q`, `out${bitRef}`],
  ];
};

const wordChip = (bitCell: Chip): Chip =>
  assemble({
    name: "Word",
    saved: true,
    inputs: [["in", WORD], ["load"], ["clk"]],
    outputs: [["out", WORD]],
    parts: { loadBar: "nand", clkBar: "nand", ...parts("cell", WORD, bitCell) },
    links: [...tie("load", "loadBar"), ...tie("clk", "clkBar"), ...each(WORD, bitLinks)],
  });

const and4Chip = (and: Chip): Chip =>
  assemble({
    name: "And4",
    saved: true,
    inputs: [["a"], ["b"], ["c"], ["d"]],
    outputs: [["y"]],
    parts: { left: and, right: and, both: and },
    links: [
      ["a", "left.a"],
      ["b", "left.b"],
      ["c", "right.a"],
      ["d", "right.b"],
      ["left.y", "both.a"],
      ["right.y", "both.b"],
      ["both.y", "y"],
    ],
  });

const termLinks = (index: number): readonly Link[] => {
  const [term, group] = [keyOf("term", index), index < HALF ? "low" : "high"];
  const pin = AND4_INPUTS[index % GROUP] ?? "a";
  return [
    [keyOf("s", index), `${term}.0`],
    [keyOf("q", index), `${term}.1`],
    [`${term}.out`, `${group}.${pin}`],
  ];
};

const muxChip = (and4: Chip): Chip =>
  assemble({
    name: "Mux8",
    saved: true,
    inputs: [...names("s", WORDS), ...names("q", WORDS)].map((name): PinSpec => [name]),
    outputs: [["y"]],
    parts: { ...parts("term", WORDS, "nand"), low: and4, high: and4, last: "nand" },
    links: [
      ...each(WORDS, termLinks),
      ["low.y", "last.0"],
      ["high.y", "last.1"],
      ["last.out", "y"],
    ],
  });

const literal = (bit: number, high: boolean): string =>
  high ? `address:${String(bit)}` : `${keyOf("inv", bit)}.out`;

const wordLinks = (index: number): readonly Link[] => {
  const [row, write, read] = [keyOf("word", index), keyOf("write", index), keyOf("read", index)];
  const high = (bit: number): boolean => ((index >> bit) & 1) === 1;
  const decode = indexes(SELECT_BITS).flatMap((bit): readonly Link[] => [
    [literal(bit, high(bit)), `${write}.${AND4_INPUTS[bit] ?? "a"}`],
    [literal(bit, high(bit)), `${read}.${AND4_INPUTS[bit] ?? "a"}`],
  ]);
  return [
    ...decode,
    ["load", `${write}.d`],
    [literal(SELECT_BITS - 1, high(SELECT_BITS - 1)), `${read}.d`],
    ["in", `${row}.in`, WORD],
    [`${write}.y`, `${row}.load`],
    ["clock", `${row}.clk`],
  ];
};

const columnLinks = (bit: number): readonly Link[] => {
  const column = keyOf("column", bit);
  const reads = indexes(WORDS).flatMap((index): readonly Link[] => [
    [`${keyOf("read", index)}.y`, `${column}.${keyOf("s", index)}`],
    [`${keyOf("word", index)}.out:${String(bit)}`, `${column}.${keyOf("q", index)}`],
  ]);
  return [...reads, [`${column}.y`, `out:${String(bit)}`]];
};

interface Cells {
  readonly and4: Chip;
  readonly word: Chip;
  readonly mux: Chip;
}

const mainChip = ({ and4, word, mux }: Cells): Chip =>
  assemble({
    name: "RAM8",
    saved: false,
    inputs: [["in", WORD], ["load"], ["address", ADDRESS_BITS]],
    outputs: [["out", WORD]],
    parts: {
      clock: "clock",
      ...parts("inv", SELECT_BITS, "nand"),
      ...parts("word", WORDS, word),
      ...parts("write", WORDS, and4),
      ...parts("read", WORDS, and4),
      ...parts("column", WORD, mux),
    },
    links: [
      ...indexes(SELECT_BITS).flatMap((bit) => tie(`address:${String(bit)}`, keyOf("inv", bit))),
      ...each(WORDS, wordLinks),
      ...each(WORD, columnLinks),
    ],
  });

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

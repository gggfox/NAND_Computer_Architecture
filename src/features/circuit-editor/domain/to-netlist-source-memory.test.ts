import { describe, expect, it } from "vitest";

import { MEMORY_PIN, piece, projectWith, wire } from "~/features/projects";
import type { Project } from "~/features/projects";
import { compileNetlist, createEngine } from "~/features/simulation";
import type { Engine } from "~/features/simulation";
import type { ChipId } from "~/shared/ids";

import { withProbes } from "./probes";
import { toNetlistSource } from "./to-netlist-source";
import { CLOCK, end, errorOf, io, nandPart, single, sourceOf } from "./to-netlist-source.fixtures";

const BYTE = 8;
const NIBBLE = 4;
const BASE = 2;
const SETTLE = 50;
const WRITE_INPUT = NIBBLE + BYTE;
const PRESET = { address: 3, value: 7 };

const ramPins = () => io([["A", NIBBLE], ["D", BYTE], "W"], [["Q", BYTE]]);

/** A RAM of 16 bytes with one preset word: A (address), D (data in), W (write), the clock, Q (out). */
const ramChip = () => {
  const pins = ramPins();
  const ram = piece({ type: "ram", wordWidth: BYTE, size: 16, words: [PRESET] });
  const clock = piece({ type: "clock" });
  const wires = [
    wire(end(pins.piece("A")), end(ram, MEMORY_PIN.address), NIBBLE),
    wire(end(pins.piece("D")), end(ram, MEMORY_PIN.dataIn), BYTE),
    wire(end(pins.piece("W")), end(ram, MEMORY_PIN.write)),
    wire(end(clock), end(ram, MEMORY_PIN.clock)),
    wire(end(ram, MEMORY_PIN.dataOut), end(pins.piece("Q")), BYTE),
  ];
  return single({ pins, parts: [ram, clock], wires });
};

/** The RAM chip, saved, inside a host that wires A, D, W and Q through it. */
const nestedRam = () => {
  const inner = ramChip();
  const saved = { ...inner.host, saved: inner.host.draft };
  const [pinA, pinD, pinW, pinQ] = saved.draft.pins;
  const outer = ramPins();
  const instance = piece({ type: "custom", chipId: saved.id });
  const wires = [
    wire(end(outer.piece("A")), end(instance, pinA?.id), NIBBLE),
    wire(end(outer.piece("D")), end(instance, pinD?.id), BYTE),
    wire(end(outer.piece("W")), end(instance, pinW?.id)),
    wire(end(instance, pinQ?.id), end(outer.piece("Q")), BYTE),
  ];
  const { host } = single({ pins: outer, parts: [instance], wires });
  return { host, project: projectWith("p", [host, saved]) };
};

const engineOf = (project: Project, chipId: ChipId): Engine => {
  const flat = toNetlistSource(project, chipId);
  if (!flat.ok) {
    return expect.unreachable("fixture flattens");
  }
  const compiled = compileNetlist(flat.value.source);
  if (!compiled.ok) {
    return expect.unreachable("fixture compiles");
  }
  return createEngine(compiled.value, 1);
};

const setBits = (engine: Engine, first: number, value: number): void => {
  const count = first === 0 ? NIBBLE : BYTE;
  for (let bit = 0; bit < count; bit += 1) {
    engine.setInput(first + bit, Math.floor(value / BASE ** bit) % BASE === 1 ? 1 : 0);
  }
};

const read = (engine: Engine): number => {
  let sum = 0;
  for (let bit = 0; bit < BYTE; bit += 1) {
    sum += engine.readOutput(bit) * BASE ** bit;
  }
  return sum;
};

describe("toNetlistSource with a RAM", () => {
  it("flattens a RAM into a memory block and memory outputs", () => {
    const { host, project } = ramChip();
    const source = sourceOf(project, host.id);
    const [block] = source?.memories ?? [];
    expect(source?.memories).toHaveLength(1);
    expect(block?.spec).toEqual({ kind: "ram", wordWidth: BYTE, size: 16 });
    expect(block?.words).toEqual([PRESET]);
    expect(block?.dataIn).toHaveLength(BYTE);
    expect(block?.write).toEqual({ kind: "input", index: WRITE_INPUT });
    expect(block?.clock).toEqual(CLOCK);
  });

  it("wires the address and the outputs bit by bit", () => {
    const { host, project } = ramChip();
    const source = sourceOf(project, host.id);
    const [block] = source?.memories ?? [];
    expect(block?.address).toEqual([0, 1, 2, 3].map((index) => ({ kind: "input", index })));
    expect(source?.outputs).toEqual(
      Array.from({ length: BYTE }, (_unused, bit) => ({ kind: "memory", block: 0, bit })),
    );
  });

  it("a circuit with no memory has no memories key", () => {
    const pins = io(["a"], ["y"]);
    const nand = nandPart();
    const wires = [
      wire(end(pins.piece("a")), end(nand, 0)),
      wire(end(pins.piece("a")), end(nand, 1)),
      wire(end(nand, 2), end(pins.piece("y"))),
    ];
    const { host, project } = single({ pins, parts: [nand], wires });
    expect(sourceOf(project, host.id)).not.toHaveProperty("memories");
  });
});

describe("a RAM that runs", () => {
  it("a preset word reads back", () => {
    const { host, project } = ramChip();
    const engine = engineOf(project, host.id);
    setBits(engine, 0, PRESET.address);
    engine.runUntilStable(SETTLE);
    expect(read(engine)).toBe(PRESET.value);
  });

  it("a written word reads back and joins the changed words", () => {
    const { host, project } = ramChip();
    const engine = engineOf(project, host.id);
    setBits(engine, 0, 9);
    setBits(engine, NIBBLE, 0xc3);
    engine.setInput(WRITE_INPUT, 1);
    engine.runUntilStable(SETTLE);
    engine.setClock(1);
    engine.runUntilStable(SETTLE);
    expect(read(engine)).toBe(0xc3);
    expect(engine.memoryWords(0)).toEqual([PRESET, { address: 9, value: 0xc3 }]);
  });
});

describe("toNetlistSource with a ROM", () => {
  it("an unconnected address pin is an UnconnectedPin error", () => {
    const pins = io([], ["Q"]);
    const rom = piece({ type: "rom", wordWidth: BYTE, size: 2, words: [] });
    const wires = [wire(end(rom, 1, 0), end(pins.piece("Q")))];
    const { host, project } = single({ pins, parts: [rom], wires });
    expect(errorOf(project, host.id)).toMatchObject({
      type: "UnconnectedPin",
      instanceId: rom.id,
      pin: MEMORY_PIN.address,
    });
  });

  it("expands a RAM inside a saved chip and numbers it", () => {
    const { host, project } = nestedRam();
    const source = sourceOf(project, host.id);
    expect(source?.memories).toHaveLength(1);
    expect(source?.memories?.[0]?.clock).toEqual(CLOCK);
    expect(source?.outputs[0]).toEqual({ kind: "memory", block: 0, bit: 0 });
  });
});

describe("memory parts beside other checks", () => {
  it("a ROM with only an address and data out flattens with no write or clock", () => {
    const pins = io([["A", NIBBLE]], [["Q", BYTE]]);
    const rom = piece({ type: "rom", wordWidth: BYTE, size: 16, words: [PRESET] });
    const wires = [
      wire(end(pins.piece("A")), end(rom, MEMORY_PIN.address), NIBBLE),
      wire(end(rom, 1), end(pins.piece("Q")), BYTE),
    ];
    const { host, project } = single({ pins, parts: [rom], wires });
    const [block] = sourceOf(project, host.id)?.memories ?? [];
    expect(block?.write).toBeUndefined();
    expect(block?.clock).toBeUndefined();
    expect(block?.dataIn).toEqual([]);
  });

  it("a RAM with no clock wire is an UnconnectedPin error", () => {
    const pins = ramPins();
    const ram = piece({ type: "ram", wordWidth: BYTE, size: 16, words: [] });
    const wires = [
      wire(end(pins.piece("A")), end(ram, MEMORY_PIN.address), NIBBLE),
      wire(end(pins.piece("D")), end(ram, MEMORY_PIN.dataIn), BYTE),
      wire(end(pins.piece("W")), end(ram, MEMORY_PIN.write)),
      wire(end(ram, MEMORY_PIN.dataOut), end(pins.piece("Q")), BYTE),
    ];
    const { host, project } = single({ pins, parts: [ram], wires });
    expect(errorOf(project, host.id)).toMatchObject({
      type: "UnconnectedPin",
      pin: MEMORY_PIN.clock,
    });
  });

  it("probing the data out pin lists each memory bit once", () => {
    const { host, project } = ramChip();
    const flat = toNetlistSource(project, host.id);
    const probed = flat.ok ? withProbes(flat.value) : undefined;
    const memoryOutputs = probed?.source.outputs.filter((ref) => ref.kind === "memory");
    expect(memoryOutputs).toHaveLength(BYTE);
  });
});

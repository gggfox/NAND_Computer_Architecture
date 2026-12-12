import { describe, expect, test } from "vitest";

import { hexOf, readRegisters } from "./registers";
import type { DebugIsa } from "./registers";

const isa: DebugIsa = {
  name: "Hack",
  registers: [
    { name: "A", width: 16 },
    { name: "D", width: 16 },
  ],
  probeNames: ["A", "D", "PC"],
};

describe("readRegisters", () => {
  test("shows the live value of a tagged register", () => {
    const reading = readRegisters(isa, new Map([["A", 0x2a]]));
    expect(reading.rows[0]).toEqual({ name: "A", width: 16, value: 0x2a });
  });

  test("names each required probe that is not tagged", () => {
    const reading = readRegisters(isa, new Map([["A", 1]]));
    expect(reading.missing).toEqual(["D", "PC"]);
    expect(reading.rows[1]?.value).toBeUndefined();
  });

  test("reports nothing missing when every probe is tagged", () => {
    const probes = new Map([
      ["A", 1],
      ["D", 2],
      ["PC", 3],
    ]);
    expect(readRegisters(isa, probes).missing).toEqual([]);
  });

  test("a value of 0 counts as tagged", () => {
    expect(readRegisters(isa, new Map([["PC", 0]])).missing).toEqual(["A", "D"]);
  });
});

describe("hexOf", () => {
  test("pads to the width of the register", () => {
    expect(hexOf(0xf, 16)).toBe("000F");
    expect(hexOf(0xbe_ef, 16)).toBe("BEEF");
  });
});

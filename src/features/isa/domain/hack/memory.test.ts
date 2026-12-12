import { describe, expect, it } from "vitest";

import { createHackRam } from "./memory";

describe("hack ram", () => {
  it("fills missing words with zero and masks values to 16 bits", () => {
    const ram = createHackRam(4, [1, 65_537]);
    expect([0, 1, 2, 3].map((address) => ram.read(address))).toEqual([1, 1, 0, 0]);
    expect(ram.size).toBe(4);
  });

  it("reads zero outside the size", () => {
    expect(createHackRam(2).read(9)).toBe(0);
  });

  it("returns a new ram on write and keeps the old one", () => {
    const before = createHackRam(2);
    const after = before.write(1, 65_540);
    expect(before.read(1)).toBe(0);
    expect(after.read(1)).toBe(4);
    expect(after.read(0)).toBe(0);
  });
});

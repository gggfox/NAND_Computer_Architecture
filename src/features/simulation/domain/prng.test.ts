import { describe, expect, test } from "vitest";

import { createPrng } from "./prng";

const take = (next: () => number, count: number): number[] =>
  Array.from({ length: count }, () => next());

describe("createPrng", () => {
  test("same seed yields the same sequence", () => {
    expect(take(createPrng(42), 5)).toEqual(take(createPrng(42), 5));
  });
  test("seed 1 yields the Mulberry32 sequence", () => {
    const values = take(createPrng(1), 3).map((value) => value * 2 ** 32);
    expect(values).toEqual([2_693_262_067, 11_749_833, 2_265_367_787]);
  });
  test("different seeds yield different sequences", () => {
    expect(take(createPrng(1), 5)).not.toEqual(take(createPrng(2), 5));
  });
  test("values are floats in [0, 1)", () => {
    for (const value of take(createPrng(7), 1000)) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});
